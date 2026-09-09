# Backup and recovery

Vellum holds signed contracts, signature evidence, invoices, payments, and audit history. A restore is only successful if **PostgreSQL and `storage/` are recovered together**. Restoring the database while losing client uploads (or the reverse) is a partial recovery.

This repository ships **on-demand full backups**. It does **not** enable PostgreSQL WAL archiving, so **point-in-time recovery (PITR) is not available** on the local Compose database.

## What is stored where

| Data | Location | Backup artifact |
| --- | --- | --- |
| Clients, contracts, templates, invoices, payments, audit logs, notifications/outbox, users, memberships | PostgreSQL | `database.dump` (`pg_dump -Fc`) |
| Signed PDFs (`SignedDocument.pdfBytes`) and SHA-256 hashes | PostgreSQL BYTEA | included in `database.dump` |
| Immutable snapshots (`ContractVersion`, `InvoiceVersion`) | PostgreSQL | included in `database.dump` |
| Signature evidence (`evidenceJson`) | PostgreSQL | included in `database.dump` |
| Client file uploads (`Document.storageKey`) | `storage/` (or `STORAGE_ROOT`) | `storage/` directory next to the dump |
| Auth secrets, API keys, `.env` | not in the database dump as plaintext application config | **never copy `.env` into `backups/`** |

Generated contract/invoice PDFs that are not signed are rendered from stored snapshots at download time. **Never regenerate a signed PDF from a live template after restore.** The BYTEA and `signedDocumentSha256` in PostgreSQL are the source of truth.

## Create a backup

```bash
docker compose up -d db
node scripts/backup.cjs
```

Writes `backups/<timestamp>/`:

- `database.dump` — PostgreSQL custom-format dump
- `storage/` — copy of private uploads
- `manifest.json` — what was backed up (no passwords, tokens, or API keys)

Optional encryption of dumps is supported in the TypeScript backup helper (`BACKUP_ENCRYPTION_KEY` / AES-256-GCM). The operator script writes an **unencrypted** dump; encrypt the `backups/` directory at rest (disk encryption or an off-site store with encryption). Do not commit backups.

Verified restore (creates a throwaway database, checks hashes, drops it):

```bash
npx vitest run src/server/backup/restore.verify.test.ts
```

## Restore

**This replaces the target database.** Stop the app first.

```bash
# Requires BACKUP_RESTORE_URL (never DATABASE_URL). See .env.example.
node scripts/restore.cjs backups/<timestamp>
```

Uses `BACKUP_RESTORE_URL` as the restore target. Then confirm cryptographic identity, not just row counts:

1. `sha256(original SignedDocument.pdfBytes) === sha256(restored SignedDocument.pdfBytes) === signedDocumentSha256`
2. `ContractVersion` snapshot identity unchanged
3. `InvoiceVersion` snapshot identity unchanged
4. Payment ledger identity unchanged
5. Audit history identity unchanged
6. Client uploads under `storage/` are byte-identical (SHA-256)
7. Org A still cannot read Org B

## Retention, encryption, off-site

| Control | What this repo provides |
| --- | --- |
| Retention | Default 14 days when using `createBackup()` (`BACKUP_RETENTION_DAYS`). Operator `scripts/backup.cjs` does not auto-delete; prune `backups/` yourself. |
| Encryption | Optional AES-256-GCM for the dump via `createBackup({ encryptSecret })`. Operator script is unencrypted — encrypt the backup volume or off-site bucket. |
| Off-site | **Not automated.** Copy `backups/<timestamp>/` to another machine or object store. A backup that only exists on the same disk as Postgres is not off-site. |

Do not store production credentials in Git. Do not put raw portal tokens, password hashes exports, or `.env` files in backup notes.

## RPO and RTO (honest)

Local Compose has **no WAL archive**, so:

- **RPO** = time since the last successful full backup you actually took and copied off-site. If you run `node scripts/backup.cjs` daily and copy off-site, RPO is about **24 hours**. If you have never backed up, RPO is **unbounded**.
- **RTO** = time to restore the dump + `storage/` and start the app. For a small local database this is typically **minutes**, dominated by dump size and whether the backup is already on the restore host.

Managed Postgres (RDS, Cloud SQL, Neon, etc.) may offer PITR with a tighter RPO. That is a **host** feature, not something this Compose file provides. Document the host’s RPO/RTO if you deploy there.

## Emergency recovery

### Database lost, `storage/` intact

Restore `database.dump` into an empty Postgres. Signed PDFs come back with the dump. Re-attach the existing `storage/` directory (or restore it if you are unsure it matches the dump). Client uploads that were added after the dump will not have matching `Document` rows.

### `storage/` lost, database intact

Restore the `storage/` tree from the same backup as the database. Rows in `Document` whose files are missing will 404 until files are restored. Signed PDFs remain available because they are BYTEA in Postgres.

### Both lost

Restore dump and `storage/` from the **same** backup timestamp. If you only have a database dump, signed contracts and financial records can still be recovered; client uploads listed in `Document` will be missing.

### Application servers lost

Redeploy the app, set `DATABASE_URL` and `STORAGE_ROOT`, restore dump + files, run `npx prisma migrate deploy` only if the dump is from an older schema (prefer dumps taken after migrate).

## Git

`backups/` and `storage/` are gitignored. Never force-add them.

## Security

Backups contain business data (names, contract text, invoices, signed PDFs). Treat `backups/` like production data. Password hashes in `User.passwordHash` are in the dump — restrict who can read backup files. Portal invitation **token hashes** (not raw tokens) are in the dump. `AUTH_SECRET`, `RESEND_API_KEY`, and `NOTIFICATIONS_CRON_SECRET` live in environment config, not in Postgres.
