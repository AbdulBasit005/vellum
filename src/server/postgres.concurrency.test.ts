import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { PrismaClient } from "@prisma/client";
import {
  handleCreateContract,
  handleIssueContract,
  handleUpdateContract,
} from "@/features/contracts/access";
import {
  handleCreateInvoice,
  handleGetInvoice,
  handleIssueInvoice,
} from "@/features/invoices/access";
import { handleRecordPayment } from "@/features/payments/access";
import { handleAcceptPortal, handleCreateSigningRequest } from "@/features/portal/access";
import { handleCompleteSignature } from "@/features/signatures/access";
import { createTestDb, resetDb, seedTwoOrganizations } from "@/test/client-harness";

const META = { ipAddress: "203.0.113.10", userAgent: "VellumConcurrencyTest/1.0" };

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

function invoiceBody(clientId: string, extras: Record<string, unknown> = {}) {
  return {
    clientId,
    currency: "USD",
    dueAt: "2026-09-01",
    taxPercent: "0",
    lines: [{ description: "Retainer", quantity: "1", unitPrice: "150.00" }],
    ...extras,
  };
}

describe("PostgreSQL concurrency", () => {
  it("prevents two payments from exceeding the outstanding balance", async () => {
    const seed = await seedTwoOrganizations(db);
    const session = { ...seed.sessionOwnerA, organizationName: "Northwind", userName: "Owner A" };
    const created = await handleCreateInvoice(db, session, invoiceBody(seed.clientA.id, { number: "INV-RACE-PAY" }));
    expect(created.status).toBe(201);
    if (created.status !== 201) throw new Error("create failed");
    await handleIssueInvoice(db, session, created.body.invoice.id);

    const [first, second] = await Promise.all([
      handleRecordPayment(db, session, {
        invoiceId: created.body.invoice.id,
        amount: "100.00",
        method: "CASH",
        receivedAt: "2026-08-20",
      }),
      handleRecordPayment(db, session, {
        invoiceId: created.body.invoice.id,
        amount: "100.00",
        method: "BANK_TRANSFER",
        receivedAt: "2026-08-20",
      }),
    ]);

    const statuses = [first.status, second.status].sort();
    expect(statuses).toEqual([201, 409]);

    const payments = await db.payment.findMany({
      where: { invoiceId: created.body.invoice.id, status: "RECORDED" },
    });
    expect(payments).toHaveLength(1);
    expect(payments[0].amountCents).toBe(10_000);

    const invoice = await handleGetInvoice(db, session, created.body.invoice.id);
    expect(invoice.status).toBe(200);
    if (invoice.status !== 200) return;
    expect(invoice.body.invoice.paidCents).toBe(10_000);
    expect(invoice.body.invoice.paidCents + invoice.body.invoice.balanceCents).toBe(15_000);
  });

  it("issues a draft invoice only once", async () => {
    const seed = await seedTwoOrganizations(db);
    const session = { ...seed.sessionOwnerA, organizationName: "Northwind" };
    const created = await handleCreateInvoice(db, session, invoiceBody(seed.clientA.id, { number: "INV-RACE-ISSUE" }));
    expect(created.status).toBe(201);
    if (created.status !== 201) throw new Error("create failed");

    const [first, second] = await Promise.all([
      handleIssueInvoice(db, session, created.body.invoice.id),
      handleIssueInvoice(db, session, created.body.invoice.id),
    ]);

    const statuses = [first.status, second.status].sort();
    expect(statuses).toEqual([200, 409]);

    const versions = await db.invoiceVersion.findMany({ where: { invoiceId: created.body.invoice.id } });
    expect(versions).toHaveLength(1);
    expect(versions[0].isImmutable).toBe(true);
    expect(versions[0].totalCents).toBe(15_000);
  });

  it("completes a signing request only once", async () => {
    const seed = await seedTwoOrganizations(db);
    const session = { ...seed.sessionOwnerA, organizationName: "Northwind" };
    const created = await handleCreateContract(db, session, {
      title: "Race Signature MSA",
      clientId: seed.clientA.id,
      body: "Payment is due within 30 days.\n\n[signature: Client]",
    });
    expect(created.status).toBe(201);
    if (created.status !== 201) throw new Error("create failed");
    await handleIssueContract(db, session, created.body.contract.id);

    const invited = await handleCreateSigningRequest(db, session, created.body.contract.id, {
      signerName: "Client Alpha",
      signerEmail: "alpha@northwind.test",
    });
    expect(invited.status).toBe(201);
    if (invited.status !== 201) throw new Error("invite failed");
    const token = invited.body.portalPath.replace("/review/", "");
    await handleAcceptPortal(db, token);

    const [first, second] = await Promise.all([
      handleCompleteSignature(db, token, { typedName: "Client Alpha", consent: true }, META),
      handleCompleteSignature(db, token, { typedName: "Client Alpha", consent: true }, META),
    ]);

    const statuses = [first.status, second.status].sort();
    expect(statuses).toEqual([200, 409]);

    const signatures = await db.signature.findMany({ where: { contractId: created.body.contract.id } });
    const documents = await db.signedDocument.findMany({ where: { contractId: created.body.contract.id } });
    expect(signatures).toHaveLength(1);
    expect(documents).toHaveLength(1);
    expect(documents[0].signedDocumentSha256).toBe(signatures[0].signedDocumentSha256);
  }, 60_000);

  it("keeps a single draft version when two edits race", async () => {
    const seed = await seedTwoOrganizations(db);
    const session = { ...seed.sessionOwnerA, organizationName: "Northwind" };
    const created = await handleCreateContract(db, session, {
      title: "Original Title",
      clientId: seed.clientA.id,
      body: "Original body.",
    });
    expect(created.status).toBe(201);
    if (created.status !== 201) throw new Error("create failed");

    const [first, second] = await Promise.all([
      handleUpdateContract(db, session, created.body.contract.id, {
        clientId: seed.clientA.id,
        title: "First Edit Title",
        body: "First edit body.",
      }),
      handleUpdateContract(db, session, created.body.contract.id, {
        clientId: seed.clientA.id,
        title: "Second Edit Title",
        body: "Second edit body.",
      }),
    ]);

    expect([first.status, second.status].every((status) => status === 200)).toBe(true);

    const versions = await db.contractVersion.findMany({
      where: { contractId: created.body.contract.id },
      orderBy: { version: "asc" },
    });
    expect(versions).toHaveLength(1);
    expect(versions[0].version).toBe(1);
    expect(["First Edit Title", "Second Edit Title"]).toContain(versions[0].title);

    const contract = await db.contract.findUnique({ where: { id: created.body.contract.id } });
    expect(contract?.currentVersion).toBe(1);
    expect(contract?.title).toBe(versions[0].title);
  });
});
