const { execFileSync } = require("node:child_process");
const { existsSync, mkdirSync, cpSync, writeFileSync, readFileSync, readdirSync, statSync } = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");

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

function parseDatabaseUrl(databaseUrl) {
  const parsed = new URL(databaseUrl);
  const dbName = decodeURIComponent(parsed.pathname.replace(/^\//, "")).split("/")[0];
  if (!dbName || !/^[A-Za-z_][A-Za-z0-9_]*$/.test(dbName)) {
    throw new Error("DATABASE_URL must use a simple database name.");
  }
  return dbName;
}

loadEnv();
const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  console.error("DATABASE_URL is required.");
  process.exit(1);
}
const dbName = parseDatabaseUrl(databaseUrl);
const stamp = new Date().toISOString().replace(/[:.]/g, "-");
const dest = path.join(root, "backups", stamp);
mkdirSync(dest, { recursive: true });

execFileSync("docker", ["compose", "exec", "-T", "db", "pg_dump", "-U", "postgres", "-Fc", "-f", "/tmp/vellum-backup.dump", dbName], {
  cwd: root,
  stdio: "inherit",
});
execFileSync("docker", ["compose", "cp", "db:/tmp/vellum-backup.dump", path.join(dest, "database.dump")], {
  cwd: root,
  stdio: "inherit",
});

const storageSrc = process.env.STORAGE_ROOT || path.join(root, "storage");
const storageDest = path.join(dest, "storage");
mkdirSync(storageDest, { recursive: true });
if (existsSync(storageSrc)) {
  cpSync(storageSrc, storageDest, { recursive: true });
}

const manifest = {
  version: 1,
  createdAt: new Date().toISOString(),
  databaseName: dbName,
  tool: "pg_dump-Fc",
  encrypted: false,
  notes: [
    "Signed PDFs live in PostgreSQL (SignedDocument.pdfBytes).",
    "Client uploads were copied from storage/.",
    "Do not regenerate signed PDFs from live templates after restore.",
    "Point-in-time recovery is not enabled on local Compose Postgres.",
  ],
};
writeFileSync(path.join(dest, "manifest.json"), `${JSON.stringify(manifest, null, 2)}\n`);
console.log(`Backup written to ${dest}`);
