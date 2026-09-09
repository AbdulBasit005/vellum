import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { PrismaClient } from "@prisma/client";
import {
  backupRoot,
  databaseUrlForName,
  parseDatabaseUrl,
  restoreDatabaseName,
  retentionDays,
  stamp,
} from "@/server/backup/config";
import {
  atomicRename,
  copyStorageTree,
  decryptBuffer,
  deriveBackupKey,
  encryptBuffer,
  ensureEmptyDir,
  listStorageFiles,
  pruneOldBackups,
  readManifest,
  storageRoot,
  writeManifest,
  type BackupManifest,
} from "@/server/backup/fs";
import { createEmptyDatabase, dropDatabase, dumpPostgres, restorePostgres } from "@/server/backup/pg";
import {
  assertCountsMatch,
  assertIdentityMatch,
  assertSignedPdfsMatch,
  collectCriticalSnapshot,
  collectIdentitySnapshot,
  collectTableCounts,
} from "@/server/backup/snapshot";

export type BackupOptions = {
  databaseUrl: string;
  cwd?: string;
  storageDir?: string;
  encryptSecret?: string;
  retentionDays?: number;
  label?: string;
};

export type RestoreOptions = {
  backupDir: string;
  databaseUrl: string;
  cwd?: string;
  storageDir?: string;
  encryptSecret?: string;
  replaceStorage?: boolean;
};

export async function createBackup(options: BackupOptions) {
  const cwd = options.cwd ?? process.cwd();
  const keepDays = options.retentionDays ?? retentionDays();
  const root = backupRoot(cwd);
  const filesRoot = options.storageDir ?? storageRoot(cwd);
  const parsed = parseDatabaseUrl(options.databaseUrl);
  const id = stamp(options.label);
  const staging = path.join(root, `.staging-${id}`);
  const finalDir = path.join(root, id);

  await ensureEmptyDir(staging);
  const dumpPath = path.join(staging, "database.dump");
  dumpPostgres(options.databaseUrl, dumpPath);

  if (options.encryptSecret) {
    const packed = encryptBuffer(await readFile(dumpPath), deriveBackupKey(options.encryptSecret));
    await writeFile(path.join(staging, "database.dump.enc"), packed);
    await writeFile(dumpPath, Buffer.alloc(0));
  }

  const storageFiles = await copyStorageTree(filesRoot, path.join(staging, "storage"));
  const db = new PrismaClient({ datasources: { db: { url: options.databaseUrl } } });
  try {
    const tables = await collectTableCounts(db);
    const critical = await collectCriticalSnapshot(db);
    const identity = await collectIdentitySnapshot(db);
    for (const row of identity.signedPdfs) {
      if (row.pdfSha256 !== row.storedSha256) {
        throw new Error(`Signed PDF ${row.id} BYTEA does not match signedDocumentSha256.`);
      }
    }
    const manifest: BackupManifest = {
      version: 1,
      createdAt: new Date().toISOString(),
      databaseName: parsed.dbName,
      tool: "pg_dump-Fc",
      encrypted: Boolean(options.encryptSecret),
      retentionDays: keepDays,
      tables,
      storage: {
        fileCount: storageFiles.length,
        totalBytes: storageFiles.reduce((sum, file) => sum + file.bytes, 0),
        files: storageFiles.map((file) => ({
          key: file.key,
          bytes: file.bytes,
          sha256: file.sha256,
        })),
      },
      critical,
      identity,
      notes: [
        "Signed PDFs are stored in PostgreSQL (SignedDocument.pdfBytes).",
        "Client uploads live under storage/ and are copied next to the dump.",
        "Do not regenerate signed PDFs from live templates after restore.",
        "Point-in-time recovery is not enabled in local Compose Postgres.",
      ],
    };
    await writeManifest(staging, manifest);
  } finally {
    await db.$disconnect();
  }

  await atomicRename(staging, finalDir);
  await pruneOldBackups(root, keepDays);
  return finalDir;
}

export async function restoreBackup(options: RestoreOptions) {
  const cwd = options.cwd ?? process.cwd();
  const manifest = await readManifest(options.backupDir);
  let dumpPath = path.join(options.backupDir, "database.dump");
  const encPath = path.join(options.backupDir, "database.dump.enc");

  if (manifest.encrypted) {
    if (!options.encryptSecret) {
      throw new Error("This backup is encrypted. Provide BACKUP_ENCRYPTION_KEY.");
    }
    const packed = await readFile(encPath);
    const plain = decryptBuffer(packed, deriveBackupKey(options.encryptSecret));
    dumpPath = path.join(options.backupDir, "database.dump.restoring");
    await writeFile(dumpPath, plain);
  }

  const parsed = parseDatabaseUrl(options.databaseUrl);
  createEmptyDatabase(options.databaseUrl, parsed.dbName);
  restorePostgres(dumpPath, options.databaseUrl);
  if (manifest.encrypted) {
    await writeFile(dumpPath, Buffer.alloc(0));
  }

  const destStorage = options.storageDir ?? storageRoot(cwd);
  if (options.replaceStorage !== false) {
    await ensureEmptyDir(destStorage);
    await copyStorageTree(path.join(options.backupDir, "storage"), destStorage);
  }

  const db = new PrismaClient({ datasources: { db: { url: options.databaseUrl } } });
  try {
    const tables = await collectTableCounts(db);
    const critical = await collectCriticalSnapshot(db);
    const identity = await collectIdentitySnapshot(db);
    assertCountsMatch(manifest.tables, tables);
    assertSignedPdfsMatch(manifest.critical.signedPdfSha256, critical.signedPdfSha256);
    if (manifest.identity) {
      assertIdentityMatch(manifest.identity, identity);
    }
    for (const pdf of identity.signedPdfs) {
      if (pdf.pdfSha256 !== pdf.storedSha256) {
        throw new Error(`Signed PDF ${pdf.id} BYTEA SHA-256 does not match signedDocumentSha256.`);
      }
    }
    if (critical.contractVersionImmutableCount !== manifest.critical.contractVersionImmutableCount) {
      throw new Error("Immutable contract version count changed after restore.");
    }
    if (critical.invoiceVersionImmutableCount !== manifest.critical.invoiceVersionImmutableCount) {
      throw new Error("Immutable invoice version count changed after restore.");
    }
    if (critical.auditLogCount !== manifest.critical.auditLogCount) {
      throw new Error("Audit log count changed after restore.");
    }
  } finally {
    await db.$disconnect();
  }

  const restoredFiles = await listStorageFiles(destStorage);
  if (restoredFiles.length !== manifest.storage.fileCount) {
    throw new Error("storage/ file count does not match the backup manifest.");
  }
  for (const expected of manifest.storage.files) {
    const found = restoredFiles.find((file) => file.key === expected.key);
    if (!found || found.sha256 !== expected.sha256) {
      throw new Error(`storage file ${expected.key} hash mismatch after restore.`);
    }
  }

  return manifest;
}

export function restoreUrlFor(sourceUrl: string) {
  const source = parseDatabaseUrl(sourceUrl);
  return databaseUrlForName(sourceUrl, restoreDatabaseName(source.dbName));
}

export { dropDatabase };
