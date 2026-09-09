import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { parseDatabaseUrl, repoRoot } from "./config";

function dockerAvailable() {
  try {
    execFileSync("docker", ["compose", "version"], { cwd: repoRoot(), stdio: "pipe" });
    return true;
  } catch {
    return false;
  }
}

function dockerExec(args: string[], input?: Buffer) {
  try {
    return execFileSync("docker", ["compose", "exec", "-T", "db", ...args], {
      cwd: repoRoot(),
      input,
      stdio: ["pipe", "pipe", "pipe"],
      maxBuffer: 512 * 1024 * 1024,
    });
  } catch (error) {
    const err = error as { stderr?: Buffer; stdout?: Buffer; message?: string };
    const detail = `${err.stderr?.toString() ?? ""}\n${err.stdout?.toString() ?? ""}`.trim();
    throw new Error(detail || err.message || "docker compose exec failed");
  }
}

function hostPgDump(connection: ReturnType<typeof parseDatabaseUrl>) {
  return execFileSync(
    "pg_dump",
    [
      "-h",
      connection.host,
      "-p",
      connection.port,
      "-U",
      connection.user,
      "-Fc",
      "-d",
      connection.dbName,
    ],
    {
      env: { ...process.env, PGPASSWORD: connection.password },
      stdio: ["pipe", "pipe", "pipe"],
      maxBuffer: 512 * 1024 * 1024,
    },
  );
}

export function dumpPostgres(databaseUrl: string, dumpPath: string) {
  const connection = parseDatabaseUrl(databaseUrl);
  if (dockerAvailable()) {
    dockerExec(["pg_dump", "-U", "postgres", "-Fc", "-f", "/tmp/vellum-backup.dump", connection.dbName]);
    execFileSync("docker", ["compose", "cp", "db:/tmp/vellum-backup.dump", dumpPath], {
      cwd: repoRoot(),
      stdio: "pipe",
    });
    return;
  }
  const dump = hostPgDump(connection);
  writeFileSync(dumpPath, dump);
}

function runPsql(databaseUrl: string, sql: string) {
  if (dockerAvailable()) {
    dockerExec(["psql", "-U", "postgres", "-d", "postgres", "-v", "ON_ERROR_STOP=1", "-c", sql]);
    return;
  }
  const connection = parseDatabaseUrl(databaseUrl);
  execFileSync(
    "psql",
    ["-h", connection.host, "-p", connection.port, "-U", connection.user, "-d", "postgres", "-v", "ON_ERROR_STOP=1", "-c", sql],
    {
      env: { ...process.env, PGPASSWORD: connection.password },
      stdio: "pipe",
    },
  );
}

export function createEmptyDatabase(databaseUrl: string, dbName: string) {
  parseDatabaseUrl(`postgresql://x:x@localhost:5432/${dbName}`);
  runPsql(databaseUrl, `SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = '${dbName}';`);
  runPsql(databaseUrl, `DROP DATABASE IF EXISTS ${dbName};`);
  runPsql(databaseUrl, `CREATE DATABASE ${dbName};`);
}

export function restorePostgres(dumpPath: string, targetUrl: string) {
  const connection = parseDatabaseUrl(targetUrl);
  if (dockerAvailable()) {
    execFileSync("docker", ["compose", "cp", dumpPath, "db:/tmp/vellum-restore.dump"], {
      cwd: repoRoot(),
      stdio: "pipe",
    });
    dockerExec([
      "pg_restore",
      "-U",
      "postgres",
      "-d",
      connection.dbName,
      "--no-owner",
      "--no-acl",
      "/tmp/vellum-restore.dump",
    ]);
    return;
  }
  execFileSync(
    "pg_restore",
    [
      "-h",
      connection.host,
      "-p",
      connection.port,
      "-U",
      connection.user,
      "-d",
      connection.dbName,
      "--no-owner",
      "--no-acl",
      dumpPath,
    ],
    {
      env: { ...process.env, PGPASSWORD: connection.password },
      stdio: "pipe",
      maxBuffer: 512 * 1024 * 1024,
    },
  );
}

export function dropDatabase(databaseUrl: string, dbName: string) {
  parseDatabaseUrl(`postgresql://x:x@localhost:5432/${dbName}`);
  runPsql(databaseUrl, `SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = '${dbName}';`);
  runPsql(databaseUrl, `DROP DATABASE IF EXISTS ${dbName};`);
}
