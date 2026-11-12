# Contract Management Platform — Agent Guide

Multi-tenant contract, invoice, and document SaaS. The interface must feel premium, calm, trustworthy, and information-dense — like Linear or the Stripe Dashboard. It must not look like a landing page, crypto dashboard, gaming UI, portfolio, or generic AI SaaS.

This file is the operational index. Skills supply depth. Project rules enforce product constraints. When they disagree, follow the precedence below.

**Module map for agents:** [docs/agent-modules.md](docs/agent-modules.md) — every feature module, server/lib layer, data model, routes, permissions, workflows, and change checklist.

## Current phase

Core MVP is complete. Hardening is complete: live membership checks on APIs, rate limiting of authentication and portal-token endpoints (Redis-backed when `REDIS_URL` is set; otherwise in-memory), and PostgreSQL as the only database.

The organization **Activity / Audit Log** at `/activity` is complete. **Email + Notifications** is complete. The **Dashboard / Command Center** at `/dashboard` is complete: a read-only aggregation over existing data. **Backup/Recovery** is complete: PostgreSQL custom-format dumps plus the `storage/` tree, with restore verification that checks signed-PDF SHA-256 identity, immutable snapshots, payments, audit, uploads, and tenant isolation. **Settings → Team** is complete: list/search members (all active members), invite/resend/cancel, role changes, revoke, hashed expiring invitations, audit + email, live membership authorization.

**Production polish** is complete for this phase: `APP_ORIGIN` production guards, production email provider checks, Redis rate-limit store (policies unchanged; fail-open), `GET /api/health`, structured server logging, Documents hidden from primary nav, Organization settings + branding (`/settings/organization`, `/settings/branding`), branded future PDF/portal renders (SignedDocument bytes never rewritten), org/invoice currency alignment (no conversion), loading skeletons, confirm dialogs, toast, focus-first-invalid, mobile PDF download-first. Production deploy blockers addressed in-repo: boot `assertProductionConfig`, health email check, portal URLs via `APP_ORIGIN`, security headers, `global-error.tsx`, Dockerfile, [docs/production-deploy.md](docs/production-deploy.md). Local Compose does not provide PITR.

**Template library V1** is complete: 14 original catalog templates in code, org-scoped idempotent install (`sourceKey` / `sourceVersion`), library UX at `/templates`, structured contract builder, and branded PDF layout from the stored snapshot. Catalog updates do not mutate installed org copies or existing contracts. **Marketing website V1** is complete at `/` (logged-in visitors still go to the workspace). Hosting and SaaS billing stay later.

**Employees + salary slips** is complete: org-scoped employee records, immutable salary slip snapshots (basic / allowances / deductions → gross / net), branded PDF preview and download, primary nav behind `employees:read`, audit actions, and MEMBER write access aligned with invoices.

**Quotations V1** is complete: letter-style org-scoped quotations (packages / services / terms), DRAFT → ISSUED (frozen client/org snapshot) → ACCEPTED / DECLINED / VOID, PDF, nav behind `quotations:read`, API + activity. **Invoice + receipt PDF redesign** is complete: Stripe-like commercial layout with highlighted bank details; void invoice confirm/action flow fixed.

**Platform admin Phase 1** is complete: separate `PlatformAdmin` auth (argon2id + TOTP), DB sessions, `AdminAuditLog`, `ADMIN_HOST` isolation in `src/proxy.ts`, fail-closed admin rate limits, ESLint/Vitest import boundary, CLI `npm run admin:create`.

**Platform billing Phases 2–5** are complete (manual provider only, no Stripe): `Plan` / `Subscription` / `SubscriptionEvent` / `PromoCode` / `PromoRedemption` / `BillingPaymentAttempt` / `DailyMetricSnapshot` / `UserGeoSeen`; org `accessStatus` + user `accountStatus`; MRR/ARR (`features/admin/revenue/mrr.ts`); admin modules (users, plans, promos, revenue/charts, failed payments, audit); live entitlement enforcement via `server/billing/access` (restricted orgs keep existing portal links — decision A); Recharts on `/admin/revenue`; `npm run admin:seed-plans`.

Do not start Documents, Stripe/PayPal gateways, or AI until the user asks.

Core workflow is locked: Client → Contract → Template → Builder → Snapshot → PDF → Portal → Signature → Invoice → Payment ledger → Receipt. Quotation is a parallel sales document flow. Employee → Salary slip → PDF is a parallel HR record flow (not payroll tax or bank remittance).

The builder consumes a specific published template version and snapshots it onto the contract. It never re-reads the live template after create. Edit draft updates the stored snapshot only. Document generation renders exclusively from the stored ContractVersion snapshot and never fetches the live template. The client portal opens an issued snapshot through a hashed, expiring invitation token. Signing records consent and evidence against that pinned snapshot and never mutates the original ContractVersion. Issued invoices store an immutable InvoiceVersion snapshot; invoice PDFs render from that snapshot only. Tax is configured on the invoice and is not a jurisdictional tax engine. Payments are a manual organization ledger: recorded amounts never charge a gateway. Invoice paid / partially paid / outstanding state is derived from the sum of recorded (non-reversed) payments, not by rewriting the issued snapshot.

Notification jobs are enqueued after the business transaction commits. Email send runs asynchronously with retries and idempotency keys. Portal clients receive email only and are never treated as organization members. Do not put passwords, raw portal tokens, token hashes, or signing evidence in notification payloads or emails.

Hardening priority: live membership checks on APIs (done), rate limiting authentication and portal-token endpoints (done; Redis optional), PostgreSQL as the only database (done), first-class Audit Log at `/activity` behind `audit:read` (done), Email + Notifications (done), Dashboard / Command Center (done), Backup/Recovery (done — restore verified), Settings → Team (done), Organization settings + branding + production polish (done), Employees + salary slips (done), Platform admin Phase 1 (done), Platform billing Phases 2–5 manual (done). Do not add Stripe, PayPal, bank APIs, automatic charging, payment webhooks, or AI until asked.

PostgreSQL is required for development, tests, and production. See [docs/database.md](docs/database.md) and [docs/backup-recovery.md](docs/backup-recovery.md). Do not add SQLite as a second Prisma provider.

## Inspect first

Do not start coding a feature until you have inspected the relevant files.

1. Understand the existing architecture and reuse what exists.
2. Do not invent APIs, components, database tables, or environment variables.
3. Identify security, permission, and tenant-isolation implications.
4. Plan the smallest clean change. Do not refactor unrelated code.
5. After implementation, validate: types, lint, a11y, responsive layout, loading/empty/error states, auth, and org isolation.

If a listed skill is missing from this machine, follow the project rules as the fallback.

## Skill routing

Load a skill when the task matches. Do not load every skill on every request.

| When | Skill |
| --- | --- |
| Marketing, landing, or public brand pages | `design-taste-frontend` |
| New product UI (app chrome, tables, forms, dashboards) | `frontend-design` + `.cursor/rules/design-system.mdc` |
| Changing existing UI | `redesign-existing-projects` — audit first, preserve behavior and IA |
| UI / a11y / UX review | `web-design-guidelines` |
| React or Next.js performance | `vercel-react-best-practices` |
| Component API design, boolean-prop sprawl | `vercel-composition-patterns` |
| Route or shared-element transitions (only if requested) | `vercel-react-view-transitions` |
| Deploying to Vercel (only if requested) | `deploy-to-vercel` |

Skills live at `~/.cursor/skills/` (and `~/.agents/skills/`). Cursor built-ins in `~/.cursor/skills-cursor/` are untouched.

## Precedence

1. **Security and organization isolation** — never yield to design or convenience.
2. **Accessibility** — never yield to visual style.
3. **This product's aesthetic** — calm, dense, business-focused.
4. **Vercel interaction guidelines** — keyboard, focus, forms, URL state, states.
5. **Routed skill** — Taste, frontend-design, or redesign, as the table above.

Hard overrides:

- Taste v2 is for landings and portfolios, not dashboards or data tables. Use it for marketing surfaces. If it is invoked on product UI, apply the locked dials below.
- `frontend-design` is for craft and anti-slop. Ignore its “bold / unexpected / gradient-mesh / custom cursor” defaults inside the app.
- `redesign-existing-projects` inspects first. Do not apply a foreign default palette over an existing system.
- `react-view-transitions` and `deploy-to-vercel` load only when that work is requested.

## Locked Taste dials

Taste defaults (`8 / 6 / 4`) are wrong for this product. Lock:

- `DESIGN_VARIANCE: 3`
- `MOTION_INTENSITY: 2`
- `VISUAL_DENSITY: 8`

Motion: CSS `opacity` and `transform` only. Honor `prefers-reduced-motion`. Never `transition: all`. Do not add GSAP or decorative motion unless explicitly requested.

## Project rules

| Rule | Applies |
| --- | --- |
| [coding-principles.mdc](.cursor/rules/coding-principles.mdc) | Always — SOLID, DRY, KISS, YAGNI, TypeScript, git, dependencies |
| [saas-architecture.mdc](.cursor/rules/saas-architecture.mdc) | Always — tenancy, domain shape, contracts, audit, copy |
| [security.mdc](.cursor/rules/security.mdc) | Always — authz, IDOR, files, secrets |
| [frontend-engineering.mdc](.cursor/rules/frontend-engineering.mdc) | `*.ts`, `*.tsx` |
| [design-system.mdc](.cursor/rules/design-system.mdc) | UI files |
| [vercel-guidelines.mdc](.cursor/rules/vercel-guidelines.mdc) | UI files |
| [accessibility.mdc](.cursor/rules/accessibility.mdc) | UI files |
| [performance.mdc](.cursor/rules/performance.mdc) | `*.ts`, `*.tsx` |
| [testing.mdc](.cursor/rules/testing.mdc) | Tests and business-logic work |

## Quality gate

Before declaring work done:

1. TypeScript and ESLint are clean; imports resolve.
2. No raw infrastructure errors reach the user.
3. Default, loading, empty, error, disabled, and permission-denied states exist where they matter.
4. Keyboard, focus, labels, and contrast are correct.
5. Every org-owned query is scoped to the authenticated organization.
6. Visual language matches existing tokens. No new random colors or radii.
7. Existing behavior still works.

Optimize for clarity, quality, and reliability — not more code.

<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
