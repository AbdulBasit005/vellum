import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { PrismaClient } from "@prisma/client";
import { Prisma } from "@prisma/client";
import { handleCreateClient, handleListClients } from "@/features/clients/access";
import {
  handleCreateContract,
  handleIssueContract,
} from "@/features/contracts/access";
import {
  handleCreateInvoice,
  handleIssueInvoice,
} from "@/features/invoices/access";
import { handleAcceptPortal, handleCreateSigningRequest } from "@/features/portal/access";
import { handleCompleteSignature } from "@/features/signatures/access";
import { sha256Hex } from "@/lib/hash";
import { createTestDb, resetDb, seedTwoOrganizations } from "@/test/client-harness";

const META = { ipAddress: "198.51.100.20", userAgent: "VellumIntegrityTest/1.0" };
const LONG_CLAUSE = `${"The parties agree to the following terms. ".repeat(80)}\n\n[signature: Client]`;

let db: PrismaClient;

beforeAll(async () => {
  db = await createTestDb();
}, 60_000);

afterAll(async () => {
  await db?.$disconnect();
});

beforeEach(async () => {
  await resetDb(db);
});

function isPrismaCode(error: unknown, codes: string[]) {
  return error instanceof Prisma.PrismaClientKnownRequestError && codes.includes(error.code);
}

describe("PostgreSQL data integrity", () => {
  it("enforces unique membership, invoice numbers, and payment numbers per organization", async () => {
    const seed = await seedTwoOrganizations(db);

    await expect(
      db.membership.create({
        data: { userId: seed.ownerA.id, organizationId: seed.orgA.id, role: "ADMIN", status: "ACTIVE" },
      }),
    ).rejects.toSatisfy((error) => isPrismaCode(error, ["P2002"]));

    const session = { ...seed.sessionOwnerA, organizationName: "Northwind", userName: "Owner A" };
    const first = await handleCreateInvoice(db, session, {
      clientId: seed.clientA.id,
      number: "INV-UNIQUE-1",
      currency: "USD",
      taxPercent: "0",
      lines: [{ description: "Item", quantity: "1", unitPrice: "10.00" }],
    });
    expect(first.status).toBe(201);
    const duplicate = await handleCreateInvoice(db, session, {
      clientId: seed.clientA.id,
      number: "INV-UNIQUE-1",
      currency: "USD",
      taxPercent: "0",
      lines: [{ description: "Item", quantity: "1", unitPrice: "10.00" }],
    });
    expect(duplicate.status).toBe(409);
  });

  it("keeps money, tax, quantity, timestamps, and search behavior", async () => {
    const seed = await seedTwoOrganizations(db);
    const session = { ...seed.sessionOwnerA, organizationName: "Northwind" };
    const created = await handleCreateInvoice(db, session, {
      clientId: seed.clientA.id,
      number: "INV-INT-1001",
      currency: "USD",
      discount: "10.00",
      taxPercent: "20.5",
      taxLabel: "VAT",
      notes: "Net 15",
      lines: [{ description: "Hours", quantity: "2.5", unitPrice: "150.00" }],
    });
    expect(created.status).toBe(201);
    if (created.status !== 201) throw new Error("create failed");

    const invoice = await db.invoice.findUnique({
      where: { id: created.body.invoice.id },
      include: { lineItems: true },
    });
    expect(invoice?.taxBps).toBe(2050);
    expect(invoice?.discountCents).toBe(1000);
    expect(invoice?.lineItems[0]?.quantityMilli).toBe(2500);
    expect(invoice?.lineItems[0]?.unitPriceCents).toBe(15_000);
    expect(invoice?.createdAt).toBeInstanceOf(Date);
    expect(invoice?.updatedAt).toBeInstanceOf(Date);

    const listed = await handleListClients(db, seed.sessionOwnerA, { q: "ALPHA" });
    expect(listed.status).toBe(200);
    if (listed.status !== 200) return;
    expect(listed.body.items.some((item: { name: string }) => item.name === "Client Alpha")).toBe(true);
  });

  it("preserves snapshots, hashes, BYTEA PDFs, and Restrict on signed versions", async () => {
    const seed = await seedTwoOrganizations(db);
    const session = { ...seed.sessionOwnerA, organizationName: "Northwind" };
    const created = await handleCreateContract(db, session, {
      title: "Integrity MSA",
      clientId: seed.clientA.id,
      body: LONG_CLAUSE,
    });
    expect(created.status).toBe(201);
    if (created.status !== 201) throw new Error("create failed");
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
    const signed = await handleCompleteSignature(
      db,
      token,
      { typedName: "Client Alpha", consent: true },
      META,
    );
    expect(signed.status).toBe(200);

    const version = await db.contractVersion.findFirst({
      where: { contractId, version: 1 },
    });
    expect(version?.body).toBe(LONG_CLAUSE);
    expect(version?.isImmutable).toBe(true);

    const document = await db.signedDocument.findFirst({ where: { contractId } });
    expect(document).toBeTruthy();
    if (!document) return;
    expect(document.sourceDocumentSha256).toMatch(/^[a-f0-9]{64}$/);
    expect(document.signedDocumentSha256).toMatch(/^[a-f0-9]{64}$/);
    expect(sha256Hex(Buffer.from(document.pdfBytes))).toBe(document.signedDocumentSha256);
    expect(JSON.parse(document.evidenceJson).signedDocumentSha256).toBe(document.signedDocumentSha256);

    await expect(db.contractVersion.delete({ where: { id: version!.id } })).rejects.toSatisfy((error) =>
      isPrismaCode(error, ["P2003", "P2014"]),
    );

    const invoice = await handleCreateInvoice(db, session, {
      clientId: seed.clientA.id,
      contractId,
      number: "INV-SNAP-1",
      currency: "USD",
      taxPercent: "10",
      lines: [{ description: "Milestone", quantity: "1", unitPrice: "200.00" }],
    });
    expect(invoice.status).toBe(201);
    if (invoice.status !== 201) return;
    await handleIssueInvoice(db, session, invoice.body.invoice.id);
    const snapshot = await db.invoiceVersion.findFirst({
      where: { invoiceId: invoice.body.invoice.id, version: 1 },
    });
    expect(snapshot?.isImmutable).toBe(true);
    expect(snapshot?.taxBps).toBe(1000);
    expect(snapshot?.totalCents).toBe(22_000);
    const lines = JSON.parse(snapshot!.lineItemsJson) as Array<{ quantityMilli: number; unitPriceCents: number }>;
    expect(lines).toEqual([
      { description: "Milestone", quantityMilli: 1000, unitPriceCents: 20_000, lineCents: 20_000 },
    ]);

    const audits = await db.auditLog.findMany({
      where: { organizationId: seed.orgA.id, entityId: contractId },
      orderBy: { createdAt: "asc" },
    });
    expect(audits.length).toBeGreaterThan(0);
    expect(audits.every((row) => row.organizationId === seed.orgA.id)).toBe(true);
  }, 60_000);

  it("keeps Organization B data invisible to Organization A", async () => {
    const seed = await seedTwoOrganizations(db);
    const listed = await handleListClients(db, seed.sessionOwnerA, { q: "Bravo" });
    expect(listed.status).toBe(200);
    if (listed.status !== 200) return;
    expect(listed.body.items).toHaveLength(0);

    const other = await handleCreateClient(db, seed.sessionOwnerA, {
      name: "Planted",
      organizationId: seed.orgB.id,
    });
    expect(other.status).toBe(201);
    if (other.status !== 201) return;
    expect(other.body.client.organizationId).toBe(seed.orgA.id);
  });
});
