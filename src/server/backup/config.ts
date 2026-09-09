import path from "node:path";

export function repoRoot() {
  return path.resolve(process.cwd());
}

export function parseDatabaseUrl(databaseUrl: string) {
  const parsed = new URL(databaseUrl);
  const dbName = decodeURIComponent(parsed.pathname.replace(/^\//, "")).split("/")[0];
  if (!dbName || !/^[A-Za-z_][A-Za-z0-9_]*$/.test(dbName)) {
    throw new Error("DATABASE_URL must use a simple database name.");
  }
  return {
    host: parsed.hostname,
    port: parsed.port || "5432",
    user: decodeURIComponent(parsed.username),
    password: decodeURIComponent(parsed.password),
    dbName,
  };
}

export function databaseUrlForName(databaseUrl: string, dbName: string) {
  if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(dbName)) {
    throw new Error("Restore database name is invalid.");
  }
  const parsed = new URL(databaseUrl);
  parsed.pathname = `/${dbName}`;
  parsed.search = "";
  return parsed.toString();
}

export function backupRoot(cwd = process.cwd()) {
  return path.join(cwd, "backups");
}

export function stamp(label?: string) {
  const iso = new Date().toISOString().replace(/[:.]/g, "-");
  return label ? `${iso}-${label}` : iso;
}

export function retentionDays() {
  const raw = process.env.BACKUP_RETENTION_DAYS?.trim();
  const parsed = raw ? Number.parseInt(raw, 10) : 14;
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 14;
}

export function restoreDatabaseName(sourceName: string) {
  const base = sourceName.replace(/_restore_verify$/, "");
  return `${base}_restore_verify`;
}
