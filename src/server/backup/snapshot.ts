import type { PrismaClient } from "@prisma/client";
import { sha256Hex } from "@/lib/hash";
import type { BackupManifest, IdentitySnapshot } from "@/server/backup/fs";

const COUNT_TABLES = [
  "Organization",
  "User",
  "Membership",
  "MembershipInvitation",
  "Client",
  "Contract",
  "ContractVersion",
  "SigningRequest",
  "Signature",
  "SignedDocument",
  "Invoice",
  "InvoiceVersion",
  "Payment",
  "AuditLog",
  "Notification",
  "NotificationJob",
  "EmailMessage",
  "Document",
] as const;

export async function collectTableCounts(db: PrismaClient) {
  const tables: Record<string, number> = {};
  tables.Organization = await db.organization.count();
  tables.User = await db.user.count();
  tables.Membership = await db.membership.count();
  tables.MembershipInvitation = await db.membershipInvitation.count();
  tables.Client = await db.client.count();
  tables.Contract = await db.contract.count();
  tables.ContractVersion = await db.contractVersion.count();
  tables.SigningRequest = await db.signingRequest.count();
  tables.Signature = await db.signature.count();
  tables.SignedDocument = await db.signedDocument.count();
  tables.Invoice = await db.invoice.count();
  tables.InvoiceVersion = await db.invoiceVersion.count();
  tables.Payment = await db.payment.count();
  tables.AuditLog = await db.auditLog.count();
  tables.Notification = await db.notification.count();
  tables.NotificationJob = await db.notificationJob.count();
  tables.EmailMessage = await db.emailMessage.count();
  tables.Document = await db.document.count();
  return tables;
}

export async function collectCriticalSnapshot(db: PrismaClient): Promise<BackupManifest["critical"]> {
  const identity = await collectIdentitySnapshot(db);
  return {
    signedDocumentCount: identity.signedPdfs.length,
    signedPdfSha256: identity.signedPdfs.map((row) => ({
      id: row.id,
      sha256: row.pdfSha256,
      bytes: row.bytes,
    })),
    contractVersionImmutableCount: await db.contractVersion.count({ where: { isImmutable: true } }),
    invoiceVersionImmutableCount: await db.invoiceVersion.count({ where: { isImmutable: true } }),
    paymentRecordedCount: await db.payment.count({ where: { status: "RECORDED" } }),
    auditLogCount: identity.auditLogs.length,
  };
}

export async function collectIdentitySnapshot(db: PrismaClient): Promise<IdentitySnapshot> {
  const [signed, contractVersions, invoiceVersions, payments, auditLogs] = await Promise.all([
    db.signedDocument.findMany({
      select: { id: true, pdfBytes: true, signedDocumentSha256: true },
      orderBy: { id: "asc" },
    }),
    db.contractVersion.findMany({
      select: {
        id: true,
        body: true,
        title: true,
        version: true,
        isImmutable: true,
        valueCents: true,
        currency: true,
      },
      orderBy: { id: "asc" },
    }),
    db.invoiceVersion.findMany({
      select: {
        id: true,
        number: true,
        version: true,
        totalCents: true,
        lineItemsJson: true,
        isImmutable: true,
      },
      orderBy: { id: "asc" },
    }),
    db.payment.findMany({
      select: {
        id: true,
        number: true,
        status: true,
        amountCents: true,
        currency: true,
        invoiceId: true,
        receivedAt: true,
      },
      orderBy: { id: "asc" },
    }),
    db.auditLog.findMany({
      select: { id: true, action: true, entityType: true, entityId: true, metadata: true },
      orderBy: { id: "asc" },
    }),
  ]);

  return {
    signedPdfs: signed.map((row) => {
      const bytes = Buffer.from(row.pdfBytes);
      return {
        id: row.id,
        bytes: bytes.length,
        pdfSha256: sha256Hex(bytes),
        storedSha256: row.signedDocumentSha256,
      };
    }),
    contractVersions: contractVersions.map((row) => ({
      id: row.id,
      sha256: sha256Hex(JSON.stringify(row)),
    })),
    invoiceVersions: invoiceVersions.map((row) => ({
      id: row.id,
      sha256: sha256Hex(JSON.stringify(row)),
    })),
    payments: payments.map((row) => ({
      id: row.id,
      sha256: sha256Hex(
        JSON.stringify({
          ...row,
          receivedAt: row.receivedAt.toISOString(),
        }),
      ),
    })),
    auditLogs: auditLogs.map((row) => ({
      id: row.id,
      sha256: sha256Hex(JSON.stringify(row)),
    })),
  };
}

export function assertIdentityMatch(before: IdentitySnapshot, after: IdentitySnapshot) {
  if (JSON.stringify(before) !== JSON.stringify(after)) {
    throw new Error("Restored cryptographic identity does not match the pre-backup snapshot.");
  }
  for (const pdf of after.signedPdfs) {
    if (pdf.pdfSha256 !== pdf.storedSha256) {
      throw new Error(`Signed PDF ${pdf.id} BYTEA SHA-256 does not match signedDocumentSha256.`);
    }
  }
}

export function assertCountsMatch(expected: Record<string, number>, actual: Record<string, number>) {
  const missing = COUNT_TABLES.filter((name) => expected[name] !== actual[name]);
  if (missing.length > 0) {
    const detail = missing
      .map((name) => `${name}: expected ${expected[name] ?? 0}, got ${actual[name] ?? 0}`)
      .join("; ");
    throw new Error(`Restore counts do not match: ${detail}`);
  }
}

export function assertSignedPdfsMatch(
  expected: BackupManifest["critical"]["signedPdfSha256"],
  actual: BackupManifest["critical"]["signedPdfSha256"],
) {
  if (expected.length !== actual.length) {
    throw new Error(
      `Signed PDF count mismatch: expected ${expected.length}, got ${actual.length}`,
    );
  }
  for (let i = 0; i < expected.length; i += 1) {
    const left = expected[i];
    const right = actual[i];
    if (left.id !== right.id || left.sha256 !== right.sha256 || left.bytes !== right.bytes) {
      throw new Error(`Signed PDF ${left.id} hash mismatch after restore.`);
    }
  }
}
