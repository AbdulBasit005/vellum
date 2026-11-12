# Vellum — Agent Module Guide

Deep technical map for AI agents working in this repo.  
Operational index and precedence live in [AGENTS.md](../AGENTS.md).  
Database, backup, and deploy details: [database.md](database.md), [backup-recovery.md](backup-recovery.md), [production-deploy.md](production-deploy.md).

**Read this before inventing APIs, tables, env vars, or UI patterns.** Reuse what exists.

---

## 1. Product in one paragraph

Multi-tenant SaaS for service businesses: clients, contract templates/builder, issued contracts with client portal signing, quotations, invoices, a **manual** payment ledger (no card gateway), employees/salary slips, org branding, team invites, audit log, and async email notifications. Aesthetic: calm, dense, trustworthy (Linear / Stripe Dashboard) — not a landing-page dashboard look inside the app.

### Locked core workflows

```
Client → Template → Contract builder → ContractVersion snapshot → PDF
      → Portal invite (hashed token) → Signature evidence → SignedDocument

Client → Quotation (DRAFT) → Issue (freeze client/org snapshot) → Accept/Decline/Void → PDF

Client → Invoice (DRAFT) → Issue → InvoiceVersion snapshot → PDF
      → Record Payment (ledger) → derive paid state → Receipt PDF

Employee → Salary slip snapshot → PDF
```

**Immutability rules agents must never break**

- Signed contracts: never overwrite signed content; changes create a new version.
- Contract PDFs / portal signing: render only from the pinned `ContractVersion` snapshot, never the live template.
- Issued invoices: `InvoiceVersion` is immutable; PDFs render from that snapshot only.
- Quotations: no `QuotationVersion` table — client/org fields freeze on the `Quotation` row at issue.
- Payments never charge a gateway; invoice status is derived from non-reversed payment sums.
- Notification jobs enqueue **after** the business transaction commits; emails are idempotent.

---

## 2. Repository layout

```
prisma/                 schema + migrations (PostgreSQL only)
src/app/                Next.js App Router (marketing, auth, workspace, portal, admin, API)
src/features/           Domain modules (preferred place for product logic)
src/features/admin/     Platform admin UI modules + registry (customer code must not import)
src/components/         Shared UI primitives + app shell
src/lib/                Shared helpers (auth, db, permissions, format, nav)
src/server/             Infrastructure: session, tenant, audit, email, rate-limit, backup
src/server/admin/       Platform admin auth, sessions, host gate, audit (customer code must not import)
src/test/               Test harnesses
docs/                   Human + agent docs
.cursor/rules/          Always-on / file-scoped coding constraints
AGENTS.md               Operational agent index + phase status
```

**Default feature shape** (mirror invoices/quotations; adapt if a stronger pattern already exists):

| File | Role |
| --- | --- |
| `schema.ts` | Zod input + list query schemas; status/currency constants |
| `service.ts` | Org-scoped DB operations, numbering, lifecycle, audit writes |
| `actions.ts` | Next.js server actions for forms (permission + validate + redirect) |
| `access.ts` | JSON API handlers used by `src/app/api/...` |
| `status.ts` | Labels, badge tones, lifecycle helpers |
| `money.ts` / `snapshot.ts` / `pdf.ts` | Domain math, immutable snapshots, PDFKit render |
| `components/` | Forms, filters, action buttons, document links |
| `*.test.ts` | Vitest unit/access tests |

Pages stay thin: load session → permission → call service → render UI.

---

## 3. Cross-cutting invariants

### Multi-tenancy

- Every org-owned row has `organizationId`.
- Derive org + user from the authenticated session (`requireOrganization` / `requirePermission` / `authorizeApiRequest`).
- **Never** trust client-provided `organizationId`, `userId`, role, or permissions.
- Scope queries with `forOrganization(organizationId)` from `src/server/tenant.ts`.
- IDOR rule: `/resource/[id]` must 404 if the row is not in the caller’s org.

### Authorization

Permissions: `src/lib/permissions.ts`. Roles: `OWNER`, `ADMIN`, `MEMBER`, `VIEWER`.

| Area | Read | Write / special |
| --- | --- | --- |
| Clients | `clients:read` | `clients:write` |
| Contracts | `contracts:read` | `contracts:write`, send: `contracts:send` |
| Templates | `templates:read` | `templates:write` |
| Invoices | `invoices:read` | `invoices:write` |
| Quotations | `quotations:read` | `quotations:write` |
| Payments | `payments:read` | record: `payments:record` |
| Employees | `employees:read` | `employees:write` |
| Documents | `documents:read` | `documents:write` (nav hidden; feature deferred) |
| Activity | `audit:read` | — |
| Org / branding | — | `org:manage` (OWNER) |
| Team | — | `members:manage` |

MEMBER has operational write (clients → employees) but not org manage, members manage, or audit. VIEWER is read-only (+ audit).

### Session vs API

- UI / server actions: `requirePermission("…:write")` then service.
- JSON APIs: `authorizeApiRequest(db, session, permission)` in `access.ts` handlers.
- Live membership is re-checked (not a stale cookie-only trust).

### Errors & security UX

- Never surface Prisma/SQL/stack traces to users.
- User copy: what happened + what to do next.
- Secrets stay server-side; never commit `.env`.
- Rate-limit auth and portal-token endpoints (`src/server/rate-limit/`).

### UI conventions

- Server Components by default; smallest `"use client"` boundary.
- URL state for filters, search, pagination, tabs, sort.
- Buttons name the action: `Create Invoice`, `Issue Quotation`, `Record Payment`.
- Tokens from the design system — no random colors/radii.
- Documents stay out of primary nav until explicitly requested.

---

## 4. Feature modules

### `clients`

**Purpose:** CRM records that everything else hangs off (contracts, invoices, quotations, payments).

**Key files:** `service.ts`, `actions.ts`, `access.ts`, `schema.ts`, `files.ts`

**Behavior:** Org-scoped clients with contacts and notes. Soft-delete via `deletedAt`. Client detail page tabs include contracts/invoices/quotations when permitted. File helpers validate uploads for client documents.

**Routes:** `/clients`, `/clients/new`, `/clients/[id]`, `/clients/[id]/edit`  
**API:** `/api/clients`, `/api/clients/[id]`, document download under clients.

---

### `templates`

**Purpose:** Publishable contract templates (variables + clauses) and a code-defined **library catalog**.

**Key files:** `service.ts`, `schema.ts`, `render.ts`, `variables.ts`, `library/`

**Behavior:**

- Templates have versions; publishing creates/pins versions.
- Library install is org-scoped and idempotent via `sourceKey` / `sourceVersion`. Catalog updates do **not** mutate installed org copies or existing contracts.
- `render.ts` fills `{{variables}}` and builds document body from snapshots/clauses.

**Routes:** `/templates`, `/templates/new`, `/templates/[id]`, `/templates/[id]/edit`  
**Do not:** re-read the live template when rendering an issued contract.

---

### `contracts`

**Purpose:** Draft → issue agreements from a **frozen builder snapshot**.

**Key files:** `builder.ts`, `service.ts`, `actions.ts`, `access.ts`, `components/contract-builder-form.tsx`, `clause-editor.tsx`, `variable-insert.tsx`

**Behavior:**

1. Builder consumes a specific published template version and snapshots structure onto the contract (`ContractVersion` / builder JSON).
2. Draft edits update the stored snapshot only.
3. Issue makes the version the issued document; PDF + portal use that snapshot only.
4. Lifecycle includes cancel/complete as implemented in service/access.

**Routes:** `/contracts`, `/contracts/new`, `/contracts/[id]`, `/contracts/[id]/edit`, `/contracts/[id]/document`  
**API:** `/api/contracts`, `/api/contracts/[id]`, `lifecycle`, `pdf`, `portal`, `signed-pdf`

**Related:** `portal` (client review/sign), `signatures` (consent/evidence), `documents` (PDF helpers/fonts).

---

### `portal` + `signatures`

**Purpose:** Client-facing review/sign flow without making the client an org member.

**Key files:** `portal/access.ts`, `portal/schema.ts`, `portal/events.ts`, `signatures/*`

**Behavior:**

- Invitation token is hashed at rest, expires, and is rate-limited.
- Portal opens an **issued** snapshot; signing records evidence against that pin.
- Never put raw tokens, hashes, passwords, or signing evidence in emails/notification payloads.
- Portal clients get email only — never membership.

**Routes:** `/review/[token]`, `/review/[token]/sign`, `/review/[token]/signature`, `/review/[token]/pdf`, decision routes.

---

### `quotations`

**Purpose:** Letter-style business quotations (packages × unit price, services list, terms, dual signatures).

**Key files:** `schema.ts`, `service.ts`, `actions.ts`, `access.ts`, `pdf.ts`, `money.ts`, `status.ts`, `components/*`

**Lifecycle:** `DRAFT` → `ISSUED` (freeze client/org snapshot fields) → `ACCEPTED` | `DECLINED` → `VOID`  
Only drafts are editable. Numbering: `QT-YYYY-####`.

**PDF:** Letter layout (TO, subject, packages, services, totals, terms, Prepared by / Accepted by). Uses shared commercial PDF helpers where appropriate.

**Routes:** `/quotations`, `/quotations/new`, `/quotations/[id]`, edit, document  
**API:** `/api/quotations`, `/api/quotations/[id]`, `lifecycle`, `pdf`  
**Permissions:** `quotations:read` / `quotations:write`

---

### `invoices`

**Purpose:** Receivables documents with line items, tax/discount, bank transfer instructions.

**Key files:** `schema.ts`, `service.ts`, `actions.ts`, `access.ts`, `pdf.ts`, `snapshot.ts`, `money.ts`, `status.ts`

**Lifecycle:** Draft → Issue (creates immutable `InvoiceVersion`) → payments update derived status (`PARTIALLY_PAID` / `PAID`) → Void only when `ISSUED` and no recorded payments.

**PDF:** Stripe-like commercial layout via `documents/commercial-doc-pdf.ts` (title, meta stack, FROM/BILL TO, hero amount, hairline table, highlighted bank panel).

**Routes:** `/invoices`, `/invoices/new`, `/invoices/[id]`, edit, document  
**API:** `/api/invoices`, lifecycle, pdf  
**Do not:** add Stripe/PayPal/automatic charging unless asked.

---

### `payments`

**Purpose:** Manual org payment ledger against issued invoices + receipt PDFs.

**Key files:** `service.ts` / ledger logic, `actions.ts`, `access.ts`, `pdf.ts`, `snapshot.ts`, `status.ts`

**Behavior:** Record / reverse payments. Invoice outstanding balance = invoice total − sum(non-reversed payments). Receipt PDF matches commercial invoice visual language. Not a bank settlement.

**Routes:** `/payments`, `/payments/new`, `/payments/[id]`, `/payments/[id]/receipt`  
**Permissions:** `payments:read`, `payments:record`

---

### `employees`

**Purpose:** Org HR records + immutable salary slip snapshots (not tax remittance / bank payroll).

**Key files:** `service.ts`, `actions.ts`, `schema.ts`, `pdf.ts`, `snapshot.ts`, components

**Behavior:** Employee CRUD; salary slip freezes basic / allowances / deductions → gross / net; branded PDF preview/download; audit actions. MEMBER write aligned with invoices.

**Routes:** `/employees`, `/employees/new`, `/employees/[id]`, edit, `/employees/[id]/slips/new`, `/employees/slips/[slipId]`, document  
**Nav:** behind `employees:read`

---

### `organization`

**Purpose:** Org profile, branding (logo, texture, brand color), bank accounts used on invoices.

**Key files:** `service.ts`, `actions.ts`, `schema.ts`, `brand.ts` (PDF brand options), `bank-accounts.ts`, `image-type.ts`, settings forms

**Routes:** `/settings`, `/settings/organization`, `/settings/branding`  
**Permission:** `org:manage` for mutating org/branding.  
**Rule:** Changing branding must not rewrite already-issued `SignedDocument` bytes; future PDFs pick up brand.

---

### `members`

**Purpose:** Team list, invite/resend/cancel, role change, revoke.

**Key files:** `service.ts`, `actions.ts`, `access.ts`, `schema.ts`, `events.ts`, `components/team-controls.tsx`

**Behavior:** Hashed expiring invitations; audit + email on invite lifecycle; live membership authorization. Accept flow at `/invite/[token]`.

**Routes:** `/settings/team`, `/invite/[token]`  
**Permission:** `members:manage`

---

### `activity`

**Purpose:** First-class append-only audit timeline for the org.

**Key files:** `schema.ts` (entity types + `ActivityAction` union), `present.ts` (labels, hrefs, copy), filters UI, access

**Behavior:** `writeAuditLog` in `src/server/audit.ts` is the write path used by features. UI at `/activity` behind `audit:read`. When adding a domain action, extend the action union + `present.ts` labels/hrefs.

---

### `notifications` + `src/server/email`

**Purpose:** In-app notifications and async outbound email.

**Key files:** `notifications/kinds.ts`, `events.ts`, `process.ts`, `schedule.ts`, `actions.ts`, `access.ts`; email providers under `src/server/email/` (Resend + memory)

**Behavior:**

1. Business write commits.
2. Enqueue `NotificationJob` with idempotency key.
3. Worker/cron (`/api/internal/notifications/run`) processes with retries.
4. `EmailMessage` rows track provider send; never duplicate on retry.

**Route:** `/notifications`  
**Do not:** put secrets or raw portal tokens in payloads.

---

### `dashboard`

**Purpose:** Read-only command center aggregating existing domain data.

**Key files:** `service.ts`, `windows.ts`, components

**Route:** `/dashboard`  
No separate write model — respect each domain’s permissions when aggregating.

---

### `documents`

**Purpose:** Shared document/PDF infrastructure (fonts, texture, blocks, commercial layout). Client file Documents product UI is **deferred** (route may exist; primary nav hidden).

**Key files:** `fonts.ts`, `pdf-texture.ts`, `blocks.ts`, `commercial-doc-pdf.ts`, `pdf.ts`, `service.ts`

**Use:** Invoice/receipt/quotation/contract PDFs share fonts + brand texture + commercial helpers. Do not start a full Documents product until asked.

---

### `marketing`

**Purpose:** Public marketing site V1.

**Routes:** `/` (logged-in → workspace), `/features`, `/pricing`, `/how-it-works`, `/about`, `/contact`, `/security`, `/resources`, `/contract-templates`, legal pages.

**Design:** Use Taste skill dials for marketing only (`DESIGN_VARIANCE: 3`, `MOTION_INTENSITY: 2`, `VISUAL_DENSITY: 8` locked in AGENTS.md). Product UI uses design-system rules, not Taste landing defaults.

---

### `auth` + `workspace`

**Purpose:** Sign-in/up UX helpers and shared empty/workspace chrome pieces.

**Routes:** `/sign-in`, `/sign-up`, `/onboarding`, `/stale-session`  
Auth config: `src/lib/auth.ts`, `src/lib/auth.config.ts` (protected path prefixes).

---

## 5. Server infrastructure (`src/server`)

| Module | Responsibility |
| --- | --- |
| `session.ts` | `getSession`, `requireUser`, `requireOrganization`, `requirePermission` |
| `membership.ts` | Active membership lookup (live checks) |
| `tenant.ts` | `forOrganization`, ownership helpers |
| `api-auth.ts` / `api-identity.ts` | API session authorization |
| `audit.ts` | Append-only audit log writes |
| `errors.ts` | `NotFoundError`, `ConflictError`, etc. |
| `app-origin.ts` | Production `APP_ORIGIN` / portal & email absolute URLs |
| `production-config.ts` | Boot-time production assertions |
| `log.ts` | Structured server logging |
| `email/` | Provider abstraction (Resend / memory) |
| `rate-limit/` | Auth + portal policies; Redis if `REDIS_URL`, else memory; fail-open |
| `backup/` | PostgreSQL custom-format dump + `storage/` tree; restore verification |
| `row-lock.ts` | Concurrency helpers where needed |

---

## 6. Shared `src/lib`

| File | Use |
| --- | --- |
| `db.ts` | Prisma client |
| `permissions.ts` | Roles + permissions matrix |
| `navigation.ts` | Primary/utility nav + permission filtering |
| `format.ts` | Dates, money, bytes |
| `bank-payment.ts` | Bank field schema + display lines for invoices |
| `form-state.ts` | Server-action form error shape |
| `revalidate-workspace.ts` | Cache revalidation after mutations |
| `hash.ts` | Token hashing (invites/portal) |
| `search.ts` | Case-insensitive contains helpers |
| `auth*.ts` | NextAuth wiring |

---

## 7. Data model (Prisma) — agent cheat sheet

PostgreSQL only. Soft deletes commonly use `deletedAt`.

| Model | Notes |
| --- | --- |
| `User`, `Organization`, `Membership`, `MembershipInvitation` | Tenancy + team |
| `OrganizationBankAccount` | Pay-to accounts for invoices |
| `Client`, `ClientContact`, `ClientNote` | CRM |
| `Template`, `TemplateVersion`, `TemplateVariable`, `TemplateClause` | Template system |
| `Contract`, `ContractVersion` | Snapshot-on-version |
| `SigningRequest`, `Signature`, `SignedDocument` | Portal + sealed PDF |
| `Document` | Uploads (product deferred) |
| `Invoice`, `InvoiceLineItem`, `InvoiceVersion` | Issued snapshot |
| `Payment` | Manual ledger rows |
| `Quotation` | Snapshot fields freeze on issue |
| `Employee`, `SalarySlip` | HR parallel flow |
| `Notification`, `NotificationJob`, `EmailMessage`, `NotificationPreference` | Async comms |
| `AuditLog` | Append-only activity |

When adding a domain: migration + schema relation on `Organization` (and usually `Client` if client-owned) + permissions + nav (if primary) + activity actions + audit writes.

---

## 8. App Router map

| Group | Paths | Audience |
| --- | --- | --- |
| `(marketing)` | `/`, features, pricing, about, … | Public |
| Auth | `/sign-in`, `/sign-up`, `/onboarding`, `/invite/[token]` | Users |
| `(app)` | `/dashboard`, clients, contracts, templates, invoices, quotations, payments, employees, activity, notifications, settings/* | Org members |
| Portal | `/review/[token]/*` | External signers |
| `(admin)` | `/admin`, `/admin/sign-in`, … | Platform operators only (`PlatformAdmin`, not org members) |
| `api/*` | REST/JSON + PDF downloads + internal notification runner + `/api/health` | Programmatic / cron |
| `api/admin/*` | Admin JSON (e.g. `/api/admin/session`) | Platform operators |

Proxy (`src/proxy.ts`) enforces `ADMIN_HOST` isolation (admin paths elsewhere → 404; customer paths on admin host → 404), then NextAuth for customer gates (`src/lib/auth.config.ts`). Admin sessions use a separate cookie + `PlatformAdminSession` table — never NextAuth.

### Platform admin + billing (Phases 1–5 complete)

- Models: `PlatformAdmin`, `PlatformAdminSession`, `AdminAuditLog` (append-only DB trigger).
- Billing models: `Plan`, `Subscription`, `SubscriptionEvent`, `PromoCode`, `PromoRedemption`, `BillingPaymentAttempt`, `DailyMetricSnapshot`, `UserGeoSeen`.
- Customer deltas: `User.accountStatus` / `lastActiveAt` / `deletionScheduledAt`; `Organization.accessStatus`.
- Auth: argon2id password + mandatory TOTP (or one-time recovery code); lockout; fail-closed rate limits.
- Create admins via `npm run admin:create`; seed plans via `npm run admin:seed-plans`.
- Env: `ADMIN_HOST`, `ADMIN_SESSION_SECRET`, `ADMIN_TOTP_ENCRYPTION_KEY`, optional `ADMIN_ALLOWED_IPS`, optional `USER_DELETION_GRACE_DAYS`.
- Module registry: `src/features/admin/registry.ts`.
- Entitlements: `src/server/billing/access.ts` (customer-safe). No subscription → `free`. RESTRICTED/SUSPENDED strip paid writes; existing portal links keep working (decision A).
- MRR/ARR: `src/features/admin/revenue/mrr.ts`. Charts: Recharts on `/admin/revenue`.
- ESLint + Vitest boundary: customer code must not import `@/features/admin` or `@/server/admin`.

---

## 9. Typical change checklist (agents)

1. **Inspect** existing feature files first (do not invent parallel stacks).
2. Confirm **tenant isolation** and the right **permission**.
3. Prefer **smallest** change; no drive-by refactors.
4. If lifecycle/audit: extend `activity` schema + `present.ts`.
5. If PDF: reuse `documents/fonts`, brand helpers, and commercial layout where applicable.
6. If email: enqueue after commit; idempotent keys; no secrets in payloads.
7. Validate: types, lint, empty/loading/error, a11y, org isolation tests when touching access/service.
8. Do **not** start Documents product, Stripe/PayPal gateways, or AI unless the user asks. Admin + manual billing exist — extend admin only via the registry; customer entitlements live in `server/billing`.
9. Do **not** commit `.env` or secrets; do not force-push / rewrite history without explicit approval.

---

## 10. Related always-on rules

| Rule | Focus |
| --- | --- |
| `.cursor/rules/coding-principles.mdc` | SOLID, DRY, KISS, YAGNI, TS, deps |
| `.cursor/rules/saas-architecture.mdc` | Tenancy, domain folders, product behavior |
| `.cursor/rules/security.mdc` | Authz, IDOR, files, errors |
| `.cursor/rules/frontend-engineering.mdc` | RSC / client boundaries |
| `.cursor/rules/design-system.mdc` | Tokens, density, calm UI |
| `.cursor/rules/accessibility.mdc` | a11y |
| `.cursor/rules/performance.mdc` | Perf |
| `.cursor/rules/testing.mdc` | Tests |
| `.cursor/rules/vercel-guidelines.mdc` | Interaction / URL state |

---

## 11. Quick “where do I…?”

| Task | Start here |
| --- | --- |
| Add a field to invoices | `features/invoices/schema.ts` → service → form → snapshot/pdf if issued |
| Add quotation lifecycle state | `quotations/schema.ts` + `status.ts` + service guards + activity actions |
| Change PDF look for invoice/receipt | `documents/commercial-doc-pdf.ts` + `invoices/pdf.ts` / `payments/pdf.ts` |
| Change contract PDF | contract/document PDF path + snapshot render (`templates/render.ts`) |
| New nav item | `lib/navigation.ts` + permission + page under `app/(app)` |
| New API route | Thin `app/api/.../route.ts` calling `features/*/access.ts` |
| Email on event | Feature service commit → `notifications` event/enqueue |
| Org branding | `organization` service + `/settings/branding` |
| Backup | `src/server/backup/*` + docs/backup-recovery.md |

---

*Last aligned with platform admin + manual billing Phases 1–5. Prefer code over this file when they disagree — then update this guide.*
