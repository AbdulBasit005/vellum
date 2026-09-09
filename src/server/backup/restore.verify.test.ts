import { mkdtemp, mkdir, writeFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { PrismaClient } from "@prisma/client";
import { handleListClients } from "@/features/clients/access";
import { handleCreateContract, handleIssueContract } from "@/features/contracts/access";
import { handleCreateInvoice, handleIssueInvoice } from "@/features/invoices/access";
import { handleRecordPayment } from "@/features/payments/access";
import { handleAcceptPortal, handleCreateSigningRequest } from "@/features/portal/access";
import { handleCompleteSignature } from "@/features/signatures/access";
import { dropDatabase } from "@/server/backup/pg";
import { parseDatabaseUrl } from "@/server/backup/config";
import { createBackup, restoreBackup, restoreUrlFor } from "@/server/backup/run";
import { collectCriticalSnapshot, collectIdentitySnapshot, assertIdentityMatch } from "@/server/backup/snapshot";
import { sha256File } from "@/server/backup/fs";
import { sha256Hex } from "@/lib/hash";
import { createTestDb, resetDb, seedTwoOrganizations } from "@/test/client-harness";

const META = { ipAddress: "198.51.100.20", userAgent: "VellumBackupTest/1.0" };
const CLAUSE = `${"The parties agree to the following terms. ".repeat(40)}\n\n[signature: Client]`;

let db: PrismaClient;
let sourceUrl: string;

beforeAll(async () => {
  db = await createTestDb();
  sourceUrl = process.env.TEST_DATABASE_URL?.trim() || "postgresql://postgres:postgres@localhost:5432/contract_saas_test";
}, 60_000);

afterAll(async () => {
  await db?.$disconnect();
});

beforeEach(async () => {
  await resetDb(db);
});

describe("backup and restore verification", () => {
  it("restores postgres BYTEA PDFs, immutable snapshots, audit, files, and tenant isolation", async () => {
    const seed = await seedTwoOrganizations(db);
    const session = { ...seed.sessionOwnerA, organizationName: "Northwind", userName: "Owner A" };
    const tmp = await mkdtemp(path.join(os.tmpdir(), "vellum-backup-"));
    const sourceStorage = path.join(tmp, "source-storage");
    const restoredStorage = path.join(tmp, "restored-storage");
    await mkdir(path.join(sourceStorage, seed.orgA.id), { recursive: true });
    await writeFile(path.join(sourceStorage, seed.orgA.id, "upload.txt"), "client-upload-bytes");

    const created = await handleCreateContract(db, session, {
      title: "Backup MSA",
      clientId: seed.clientA.id,
      body: CLAUSE,
    });
    expect(created.status).toBe(201);
    if (created.status !== 201) throw new Error("contract create failed");
    const contractId = created.body.contract.id;
    await handleIssueContract(db, session, contractId);
    const invited = await handleCreateSigningRequest(db, session, contractId, {
      signerName: "Client Alpha",
      signerEmail: "alpha@northwind.test",
    });
    expect(invited.status).toBe(201);
    if (invited.status !== 201) throw new Error("invite failed");
    const token = invited.body.portalPath.replace("/review/", "");
    await handleAcceptPortal(db, token);
    const signed = await handleCompleteSignature(db, token, { typedName: "Client Alpha", consent: true }, META);
    expect(signed.status).toBe(200);

    const invoice = await handleCreateInvoice(db, session, {
      clientId: seed.clientA.id,
      contractId,
      number: "INV-BACKUP-1",
      currency: "USD",
      taxPercent: "10",
      lines: [{ description: "Milestone", quantity: "1", unitPrice: "200.00" }],
    });
    expect(invoice.status).toBe(201);
    if (invoice.status !== 201) throw new Error("invoice create failed");
    await handleIssueInvoice(db, session, invoice.body.invoice.id);
    const paid = await handleRecordPayment(db, session, {
      invoiceId: invoice.body.invoice.id,
      amount: "50.00",
      method: "BANK_TRANSFER",
      receivedAt: "2026-08-20",
    });
    expect(paid.status).toBe(201);

    const before = await collectCriticalSnapshot(db);
    const beforeIdentity = await collectIdentitySnapshot(db);
    expect(before.signedDocumentCount).toBe(1);
    const pdf = await db.signedDocument.findFirst({ where: { contractId } });
    expect(pdf).toBeTruthy();
    if (!pdf) return;
    const originalPdfSha256 = sha256Hex(Buffer.from(pdf.pdfBytes));
    expect(originalPdfSha256).toBe(pdf.signedDocumentSha256);
    expect(beforeIdentity.signedPdfs[0]?.pdfSha256).toBe(originalPdfSha256);
    expect(beforeIdentity.signedPdfs[0]?.storedSha256).toBe(originalPdfSha256);

    const originalUpload = path.join(sourceStorage, seed.orgA.id, "upload.txt");
    const originalUploadSha256 = await sha256File(originalUpload);

    // Release the suite connection before dump/restore so Postgres is not locked.
    await db.$disconnect();

    const backupDir = await createBackup({
      databaseUrl: sourceUrl,
      cwd: tmp,
      storageDir: sourceStorage,
      encryptSecret: "backup-test-key",
      retentionDays: 14,
      label: "verify",
    });

    const restoreUrl = restoreUrlFor(sourceUrl);
    try {
      const manifest = await restoreBackup({
        backupDir,
        databaseUrl: restoreUrl,
        cwd: tmp,
        storageDir: restoredStorage,
        encryptSecret: "backup-test-key",
      });

      const restored = new (await import("@prisma/client")).PrismaClient({
        datasources: { db: { url: restoreUrl } },
      });
      try {
        const after = await collectCriticalSnapshot(restored);
        const afterIdentity = await collectIdentitySnapshot(restored);
        assertIdentityMatch(beforeIdentity, afterIdentity);

        const restoredPdf = await restored.signedDocument.findFirst({ where: { contractId } });
        expect(restoredPdf).toBeTruthy();
        if (!restoredPdf) return;
        const restoredPdfSha256 = sha256Hex(Buffer.from(restoredPdf.pdfBytes));

        // Cryptographic identity of the signed PDF BYTEA
        expect(restoredPdfSha256).toBe(originalPdfSha256);
        expect(restoredPdfSha256).toBe(restoredPdf.signedDocumentSha256);
        expect(afterIdentity.signedPdfs[0]?.pdfSha256).toBe(originalPdfSha256);
        expect(afterIdentity.signedPdfs[0]?.storedSha256).toBe(originalPdfSha256);

        // Immutable snapshots, payment ledger, and audit history unchanged
        expect(afterIdentity.contractVersions).toEqual(beforeIdentity.contractVersions);
        expect(afterIdentity.invoiceVersions).toEqual(beforeIdentity.invoiceVersions);
        expect(afterIdentity.payments).toEqual(beforeIdentity.payments);
        expect(afterIdentity.auditLogs).toEqual(beforeIdentity.auditLogs);

        expect(after.signedDocumentCount).toBe(before.signedDocumentCount);
        expect(after.contractVersionImmutableCount).toBe(before.contractVersionImmutableCount);
        expect(after.invoiceVersionImmutableCount).toBe(before.invoiceVersionImmutableCount);
        expect(after.paymentRecordedCount).toBe(before.paymentRecordedCount);
        expect(after.auditLogCount).toBe(before.auditLogCount);

        // Client uploads byte-identical
        const restoredUpload = path.join(restoredStorage, seed.orgA.id, "upload.txt");
        expect(await sha256File(restoredUpload)).toBe(originalUploadSha256);

        const version = await restored.contractVersion.findFirst({ where: { contractId, version: 1 } });
        expect(version?.body).toBe(CLAUSE);
        expect(version?.isImmutable).toBe(true);

        const invoiceVersion = await restored.invoiceVersion.findFirst({
          where: { invoiceId: invoice.body.invoice.id },
        });
        expect(invoiceVersion?.isImmutable).toBe(true);
        expect(invoiceVersion?.totalCents).toBeGreaterThan(0);

        const listed = await handleListClients(restored, seed.sessionOwnerA, { q: "Bravo" });
        expect(listed.status).toBe(200);
        if (listed.status === 200) {
          expect(listed.body.items).toHaveLength(0);
        }
        const own = await handleListClients(restored, seed.sessionOwnerA, { q: "Alpha" });
        expect(own.status).toBe(200);
        if (own.status === 200) {
          expect(own.body.items.some((item: { name: string }) => item.name === "Client Alpha")).toBe(true);
        }
        expect(manifest.encrypted).toBe(true);
        expect(manifest.critical.signedDocumentCount).toBe(1);
      } finally {
        await restored.$disconnect();
      }
    } finally {
      dropDatabase(sourceUrl, parseDatabaseUrl(restoreUrl).dbName);
      await rm(tmp, { recursive: true, force: true });
      db = new (await import("@prisma/client")).PrismaClient({
        datasources: { db: { url: sourceUrl } },
      });
    }
  }, 180_000);
});
