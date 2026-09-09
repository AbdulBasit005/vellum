# SQLite migration history

These SQL files were generated while Vellum used SQLite. They are **not** applied by Prisma.

PostgreSQL cannot replay SQLite migrations (`TEXT` primary keys, `DATETIME`, inline `CONSTRAINT` syntax). Production, development, and tests now use a single PostgreSQL baseline in `prisma/migrations/`.

Existing local `prisma/dev.db` files are not imported automatically. Point `DATABASE_URL` at PostgreSQL, run `npx prisma migrate deploy`, and re-seed QA accounts if needed.
