import { createCipheriv, createDecipheriv, createHash, randomBytes, scryptSync } from "node:crypto";
import { createReadStream } from "node:fs";
import { mkdir, readdir, readFile, rename, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";

export type RecordIdentity = {
  id: string;
  sha256: string;
};

export type SignedPdfIdentity = {
  id: string;
  bytes: number;
  pdfSha256: string;
  storedSha256: string;
};

export type IdentitySnapshot = {
  signedPdfs: SignedPdfIdentity[];
  contractVersions: RecordIdentity[];
  invoiceVersions: RecordIdentity[];
  payments: RecordIdentity[];
  auditLogs: RecordIdentity[];
};

export type BackupManifest = {
  version: 1;
  createdAt: string;
  databaseName: string;
  tool: "pg_dump-Fc";
  encrypted: boolean;
  retentionDays: number;
  tables: Record<string, number>;
  storage: {
    fileCount: number;
    totalBytes: number;
    files: Array<{ key: string; bytes: number; sha256: string }>;
  };
  critical: {
    signedDocumentCount: number;
    signedPdfSha256: Array<{ id: string; sha256: string; bytes: number }>;
    contractVersionImmutableCount: number;
    invoiceVersionImmutableCount: number;
    paymentRecordedCount: number;
    auditLogCount: number;
  };
  identity?: IdentitySnapshot;
  notes: string[];
};

export function backupRoot(cwd = process.cwd()) {
  return path.join(cwd, "backups");
}

export function storageRoot(cwd = process.cwd()) {
  const fromEnv = process.env.STORAGE_ROOT?.trim();
  if (fromEnv) return fromEnv;
  return path.join(cwd, "storage");
}

export function deriveBackupKey(secret: string) {
  return scryptSync(secret, "vellum-backup-v1", 32);
}

export function encryptBuffer(plain: Buffer, key: Buffer) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const ciphertext = Buffer.concat([cipher.update(plain), cipher.final()]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([Buffer.from("VLM1"), iv, tag, ciphertext]);
}

export function decryptBuffer(packed: Buffer, key: Buffer) {
  if (packed.length < 32 || packed.subarray(0, 4).toString("utf8") !== "VLM1") {
    throw new Error("Encrypted backup header is invalid.");
  }
  const iv = packed.subarray(4, 16);
  const tag = packed.subarray(16, 32);
  const ciphertext = packed.subarray(32);
  const decipher = createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]);
}

export async function sha256File(filePath: string) {
  const hash = createHash("sha256");
  const stream = createReadStream(filePath);
  for await (const chunk of stream) {
    hash.update(chunk);
  }
  return hash.digest("hex");
}

export async function listStorageFiles(root: string) {
  const files: Array<{ key: string; abs: string; bytes: number; sha256: string }> = [];

  async function walk(dir: string, prefix: string) {
    let entries;
    try {
      entries = await readdir(dir, { withFileTypes: true });
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return;
      throw error;
    }
    for (const entry of entries) {
      const abs = path.join(dir, entry.name);
      const key = prefix ? `${prefix}/${entry.name}` : entry.name;
      if (entry.isDirectory()) {
        await walk(abs, key.replace(/\\/g, "/"));
      } else if (entry.isFile()) {
        const info = await stat(abs);
        files.push({
          key: key.replace(/\\/g, "/"),
          abs,
          bytes: info.size,
          sha256: await sha256File(abs),
        });
      }
    }
  }

  await walk(root, "");
  files.sort((a, b) => a.key.localeCompare(b.key));
  return files;
}

export async function copyStorageTree(sourceRoot: string, destRoot: string) {
  const files = await listStorageFiles(sourceRoot);
  await mkdir(destRoot, { recursive: true });
  for (const file of files) {
    const dest = path.join(destRoot, ...file.key.split("/"));
    await mkdir(path.dirname(dest), { recursive: true });
    await writeFile(dest, await readFile(file.abs));
  }
  return files;
}

export async function ensureEmptyDir(dir: string) {
  await rm(dir, { recursive: true, force: true });
  await mkdir(dir, { recursive: true });
}

export async function writeManifest(dir: string, manifest: BackupManifest) {
  await writeFile(path.join(dir, "manifest.json"), `${JSON.stringify(manifest, null, 2)}\n`, "utf8");
}

export async function readManifest(dir: string): Promise<BackupManifest> {
  const raw = await readFile(path.join(dir, "manifest.json"), "utf8");
  return JSON.parse(raw) as BackupManifest;
}

export async function pruneOldBackups(root: string, retentionDays: number) {
  if (!Number.isFinite(retentionDays) || retentionDays <= 0) return [];
  const cutoff = Date.now() - retentionDays * 24 * 60 * 60 * 1000;
  let entries;
  try {
    entries = await readdir(root, { withFileTypes: true });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw error;
  }
  const removed: string[] = [];
  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    const full = path.join(root, entry.name);
    const info = await stat(full);
    if (info.mtimeMs < cutoff) {
      await rm(full, { recursive: true, force: true });
      removed.push(entry.name);
    }
  }
  return removed;
}

export async function atomicRename(from: string, to: string) {
  await mkdir(path.dirname(to), { recursive: true });
  await rename(from, to);
}
