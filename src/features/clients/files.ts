import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

const MAX_BYTES = 10 * 1024 * 1024;
const ALLOWED_TYPES = new Set([
  "application/pdf",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "image/png",
  "image/jpeg",
  "text/plain",
]);

export function storageRoot() {
  const fromEnv = process.env.STORAGE_ROOT?.trim();
  if (fromEnv) return fromEnv;
  return path.join(process.cwd(), "storage");
}

/** Runtime uploads live outside the traced Next bundle. */
export function joinStoragePath(...segments: string[]) {
  return path.join(/*turbopackIgnore: true*/ storageRoot(), ...segments);
}

export function assertSafeUpload(file: File) {
  if (file.size <= 0) {
    return "Choose a file to upload.";
  }
  if (file.size > MAX_BYTES) {
    return "File must be 10 MB or smaller.";
  }
  if (!ALLOWED_TYPES.has(file.type)) {
    return "Upload a PDF, Word document, PNG, JPEG, or text file.";
  }
  return null;
}

export async function storePrivateFile(organizationId: string, file: File) {
  const documentId = randomUUID();
  const storageKey = path.posix.join(organizationId, documentId);
  const dest = joinStoragePath(organizationId);
  await mkdir(dest, { recursive: true });
  const bytes = Buffer.from(await file.arrayBuffer());
  await writeFile(joinStoragePath(organizationId, documentId), bytes);
  return { documentId, storageKey };
}

export function resolvePrivateFile(storageKey: string) {
  const normalized = path.normalize(storageKey).replace(/^(\.\.(\/|\\|$))+/, "");
  return joinStoragePath(normalized);
}
