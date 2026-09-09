import path from "node:path";
import { createBackup, restoreBackup } from "./run";

async function main() {
  const command = process.argv[2];
  if (command === "create") {
    const databaseUrl = process.env.DATABASE_URL;
    if (!databaseUrl) {
      console.error("DATABASE_URL is required.");
      process.exit(1);
    }
    const dir = await createBackup({
      databaseUrl,
      encryptSecret: process.env.BACKUP_ENCRYPTION_KEY,
    });
    console.log(`Backup written to ${dir}`);
    return;
  }

  if (command === "restore") {
    const backupDir = process.argv[3];
    const targetUrl = process.env.BACKUP_RESTORE_URL;
    if (!backupDir || !targetUrl) {
      console.error("Restore requires a backup directory and BACKUP_RESTORE_URL (never DATABASE_URL).");
      process.exit(1);
    }
    await restoreBackup({
      backupDir: path.resolve(backupDir),
      databaseUrl: targetUrl,
      encryptSecret: process.env.BACKUP_ENCRYPTION_KEY,
    });
    console.log("Restored dump into BACKUP_RESTORE_URL.");
    return;
  }

  console.error("Usage: node --experimental-strip-types src/server/backup/cli.ts <create|restore> [backup-dir]");
  process.exit(1);
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
