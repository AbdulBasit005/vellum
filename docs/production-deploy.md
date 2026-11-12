# Production deployment

Operational runbook only. Does **not** change product semantics (snapshots, signatures, payments, tenancy).

Prefer a **long-running Node host** with a **persistent volume** (Railway, Fly.io, Render, or a VPS). Do **not** deploy to ephemeral serverless filesystems until client uploads and org logos move to object storage.

Signed PDFs live in PostgreSQL `BYTEA` and survive without disk. Client uploads and branding logos do **not**.

## Required environment

| Variable | Value |
| --- | --- |
| `NODE_ENV` | `production` |
| `DATABASE_URL` | Managed PostgreSQL connection string |
| `AUTH_SECRET` | ≥ 32 random characters |
| `AUTH_URL` | Public HTTPS origin (e.g. `https://app.example.com`) |
| `APP_ORIGIN` | Same public HTTPS origin (no trailing slash) |
| `EMAIL_PROVIDER` | `resend` |
| `RESEND_API_KEY` | Resend API key |
| `EMAIL_FROM` | Verified sender, e.g. `Vellum <noreply@example.com>` |
| `REDIS_URL` | Redis URL (required for multi-instance rate limits) |
| `STORAGE_ROOT` | Absolute path on a **persistent** volume |
| `NOTIFICATIONS_CRON_SECRET` | Bearer secret for the notification cron |
| `ADMIN_HOST` | Admin hostname. Prefer `admin.example.com`. On single-domain Vercel, set to the same host as `APP_ORIGIN` (isolation auto-skips). |
| `ADMIN_SESSION_SECRET` | ≥ 32 characters; seals admin session cookies |
| `ADMIN_TOTP_ENCRYPTION_KEY` | ≥ 32 characters (or 64 hex); encrypts admin TOTP secrets |
| `ADMIN_SINGLE_HOST` | Optional `true` to force app+admin on one host |

Optional admin: `ADMIN_ALLOWED_IPS` (comma-separated). Optional ops: `BACKUP_DIR`, `BACKUP_RETENTION_DAYS`, `BACKUP_RESTORE_URL`, `BACKUP_ENCRYPTION_KEY`.

Admin UI path: `https://<ADMIN_HOST>/admin/sign-in` (create operators with `npm run admin:create`).

On boot, `src/instrumentation.ts` calls `assertProductionConfig()` and refuses to start if `AUTH_SECRET`, email, or `APP_ORIGIN` are invalid in production. When `ADMIN_HOST` is set, admin session/TOTP secrets are also required.

Create platform admins only via CLI (no public sign-up):

```bash
npm run admin:create -- --email you@example.com
```

## Deploy steps

1. Provision managed Postgres (prefer a plan with PITR / automated backups).
2. Provision Redis.
3. Attach a persistent volume; set `STORAGE_ROOT` to a directory on that volume.
4. Set all required env vars (HTTPS origins only).
5. Build and start:

```bash
npm ci
npx prisma migrate deploy
npx prisma generate
npm run build
npm run start
```

6. Point DNS + TLS at the app (platform HTTPS or reverse proxy).
7. Confirm `GET /api/health` returns `{ "ok": true, "status": "healthy" }`.
8. Schedule cron (every 1–5 minutes):

```http
POST /api/internal/notifications/run
Authorization: Bearer <NOTIFICATIONS_CRON_SECRET>
```

9. Take a first backup (database dump **and** `storage/`), copy off-site, then run restore verification against a throwaway database when possible.
10. Wire log/error monitoring to structured stdout (`src/server/log.ts`).

## Health checks

`GET /api/health` reports:

- `database`: `up` | `down`
- `redis`: `up` | `down` | `skipped` (skipped when `REDIS_URL` unset)
- `email`: `ok` | `misconfigured` | `skipped` (skipped outside production)

Returns **503** when database is down, Redis is configured-but-down, or production email config is misconfigured. Response body never includes secrets or connection strings.

## Backup

See [backup-recovery.md](backup-recovery.md).

- Restore requires the **same** dump timestamp for Postgres **and** `storage/`.
- Local Compose has **no PITR**. Production should rely on the host’s automated backups/PITR **plus** an application-level dump+storage copy if you need portable restores.
- Never put `.env` inside `backups/`.

## What not to do on this host

- Do not run `prisma db push` in production.
- Do not regenerate signed PDFs or rewrite `SignedDocument` / snapshot rows after restore.
- Do not deploy multiple app instances without `REDIS_URL`.
- Do not point `STORAGE_ROOT` at an ephemeral container filesystem.

## After go-live (business track — not this runbook)

1. Finalize Vellum brand + marketing site (narrow workflow positioning).
2. Add SaaS billing (Stripe subscriptions).
3. Onboard 5–10 service businesses and watch the full workflow.
