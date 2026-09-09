# PostgreSQL

PostgreSQL is the only database Vellum uses. Development, CI, and production share one Prisma schema (`provider = "postgresql"`). SQLite is not a supported runtime.

## Local setup

1. Copy `.env.example` to `.env`. Do not commit `.env`.
2. Start Postgres:

```bash
docker compose up -d db
```

The Compose service creates `contract_saas` (app) and, on a **fresh** volume, `contract_saas_test` (Vitest). If the volume already existed, the test harness creates `contract_saas_test` on first `npm test`.

If host port 5432 is already taken, set `POSTGRES_PORT` in `.env` (Compose reads it) and use the same port in `DATABASE_URL` / `TEST_DATABASE_URL`.

3. Apply migrations to the empty application database:

```bash
npx prisma migrate deploy
npx prisma generate
```

4. Start the app (`npm run dev`) and seed QA accounts by running any HTTP QA script such as `node scripts/qa-clients.cjs`. Those scripts upsert `qa-owner-a@vellum.test` and related users; they do not rewrite legal or financial documents.

## Production / CI

- Set `DATABASE_URL` to the PostgreSQL connection string. Never commit credentials.
- Run `npx prisma migrate deploy` against an empty or already-migrated database. Do not use `prisma db push` in production.
- Point tests at `TEST_DATABASE_URL` (a dedicated database, not the production schema).
- Back up PostgreSQL and client uploads together. See [backup-recovery.md](backup-recovery.md). This app ships `pg_dump`/`pg_restore` plus a copy of `storage/`. Signed PDFs live in Postgres `BYTEA`, not in `storage/`.

## Existing SQLite files

`prisma/dev.db` is not imported. Historical SQLite SQL lives in `prisma/history/sqlite/` and is not applied. After switching, re-seed local QA users if you still need them.

Do not regenerate contract PDFs, invoice PDFs, or signed BYTEA documents as part of a database cutover. `ContractVersion`, `InvoiceVersion`, `SignedDocument`, `Payment`, and `AuditLog` rows must keep their stored values.

## Migrations after this baseline

```bash
npx prisma migrate dev --name describe_the_change
```

That writes a new folder under `prisma/migrations/`. Review the SQL, commit it, and deploy with `migrate deploy`.
