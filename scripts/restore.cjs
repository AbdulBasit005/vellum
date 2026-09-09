const { execFileSync } = require("node:child_process");
const { existsSync, cpSync, mkdirSync, rmSync, readFileSync } = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const backupDir = process.argv[2];
if (!backupDir) {
  console.error("Usage: node scripts/restore.cjs <backup-dir>");
  process.exit(1);
}

function loadEnv() {
  const envFile = path.join(root, ".env");
  if (!existsSync(envFile)) return;
  for (const line of readFileSync(envFile, "utf8").split(/\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq <= 0) continue;
    const key = trimmed.slice(0, eq);
    let value = trimmed.slice(eq + 1);
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    if (!process.env[key]) process.env[key] = value;
  }
}

loadEnv();
const databaseUrl = process.env.BACKUP_RESTORE_URL;
if (!databaseUrl) {
  console.error("BACKUP_RESTORE_URL is required. Never restore into DATABASE_URL.");
  process.exit(1);
}
const parsed = new URL(databaseUrl);
const dbName = decodeURIComponent(parsed.pathname.replace(/^\//, "")).split("/")[0];
if (!dbName || !/^[A-Za-z_][A-Za-z0-9_]*$/.test(dbName)) {
  console.error("BACKUP_RESTORE_URL must use a simple database name.");
  process.exit(1);
}
const dumpPath = path.join(backupDir, "database.dump");
if (!existsSync(dumpPath)) {
  console.error("database.dump is missing from the backup directory.");
  process.exit(1);
}

execFileSync("docker", ["compose", "exec", "-T", "db", "psql", "-U", "postgres", "-d", "postgres", "-v", "ON_ERROR_STOP=1", "-c", `SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = '${dbName}';`], {
  cwd: root,
  stdio: "inherit",
});
execFileSync("docker", ["compose", "exec", "-T", "db", "psql", "-U", "postgres", "-d", "postgres", "-v", "ON_ERROR_STOP=1", "-c", `DROP DATABASE IF EXISTS ${dbName};`], {
  cwd: root,
  stdio: "inherit",
});
execFileSync("docker", ["compose", "exec", "-T", "db", "psql", "-U", "postgres", "-d", "postgres", "-v", "ON_ERROR_STOP=1", "-c", `CREATE DATABASE ${dbName};`], {
  cwd: root,
  stdio: "inherit",
});
execFileSync("docker", ["compose", "cp", dumpPath, "db:/tmp/vellum-restore.dump"], { cwd: root, stdio: "inherit" });
execFileSync("docker", ["compose", "exec", "-T", "db", "pg_restore", "-U", "postgres", "-d", dbName, "--no-owner", "--no-acl", "/tmp/vellum-restore.dump"], {
  cwd: root,
  stdio: "inherit",
});

const storageSrc = path.join(backupDir, "storage");
const storageDest = process.env.STORAGE_ROOT || path.join(root, "storage");
if (existsSync(storageSrc)) {
  rmSync(storageDest, { recursive: true, force: true });
  mkdirSync(storageDest, { recursive: true });
  cpSync(storageSrc, storageDest, { recursive: true });
}
console.log("Restore complete. Verify signed PDF hashes before resuming traffic.");
