import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { PrismaClient } from "@prisma/client";
import {
  handleCreateInvoice,
  handleGetInvoice,
  handleIssueInvoice,
  handleVoidInvoice,
} from "@/features/invoices/access";
import {
  handleGetPayment,
  handleGetPaymentReceipt,
  handleListPayments,
  handleRecordPayment,
  handleReversePayment,
  responseLeaksPayment,
} from "@/features/payments/access";
import { renderPaymentReceiptPdf } from "@/features/payments/pdf";
import { receiptFromPayment } from "@/features/payments/snapshot";
import { createTestDb, resetDb, seedTwoOrganizations } from "@/test/client-harness";

const SECRET = "PAY-B-SECRET";

let db: PrismaClient;

beforeAll(async () => {
  db = await createTestDb();
}, 30_000);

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

async function seedIssuedInvoices() {
  const seed = await seedTwoOrganizations(db);
  const sessionA = { ...seed.sessionOwnerA, organizationName: "Northwind", userName: "Owner A" };
  const sessionB = { ...seed.sessionOwnerB, organizationName: "Contoso", userName: "Owner B" };
  const sessionViewerA = { ...seed.sessionViewerA, organizationName: "Northwind", userName: "Viewer A" };

  const createdA = await handleCreateInvoice(db, sessionA, invoiceBody(seed.clientA.id, { number: "INV-PAY-A" }));
  expect(createdA.status).toBe(201);
  if (createdA.status !== 201) throw new Error("create A failed");
  await handleIssueInvoice(db, sessionA, createdA.body.invoice.id);

  const createdB = await handleCreateInvoice(db, sessionB, invoiceBody(seed.clientB.id, { number: SECRET }));
  expect(createdB.status).toBe(201);
  if (createdB.status !== 201) throw new Error("create B failed");
  await handleIssueInvoice(db, sessionB, createdB.body.invoice.id);

  const draftA = await handleCreateInvoice(db, sessionA, invoiceBody(seed.clientA.id, { number: "INV-PAY-DRAFT" }));
  expect(draftA.status).toBe(201);
  if (draftA.status !== 201) throw new Error("draft failed");

  return {
    ...seed,
    sessionA,
    sessionB,
    sessionViewerA,
    invoiceAId: createdA.body.invoice.id,
    invoiceBId: createdB.body.invoice.id,
    draftAId: draftA.body.invoice.id,
  };
}

describe("payment isolation and permissions", () => {
  it("does not leak Organization B payments to Organization A", async () => {
    const seed = await seedIssuedInvoices();
    const created = await handleRecordPayment(db, seed.sessionB, {
      invoiceId: seed.invoiceBId,
      amount: "50.00",
      method: "BANK_TRANSFER",
      receivedAt: "2026-08-20",
      notes: SECRET,
    });
    expect(created.status).toBe(201);
    if (created.status !== 201) return;

    const list = await handleListPayments(db, seed.sessionA, {});
    expect(list.status).toBe(200);
    if (list.status !== 200) return;
    expect(responseLeaksPayment(list.body, SECRET)).toBe(false);
    expect(JSON.stringify(list.body)).not.toContain(seed.orgB.id);

    const missing = await handleGetPayment(db, seed.sessionA, created.body.payment.id);
    expect(missing.status).toBe(404);
    expect(responseLeaksPayment(missing.body, SECRET)).toBe(false);

    const pdf = await handleGetPaymentReceipt(db, seed.sessionA, created.body.payment.id, { download: true });
    expect(pdf.status).toBe(404);
    expect(responseLeaksPayment(pdf.body, SECRET)).toBe(false);
  });

  it("lets a viewer read but not record or reverse", async () => {
    const seed = await seedIssuedInvoices();
    const created = await handleRecordPayment(db, seed.sessionA, {
      invoiceId: seed.invoiceAId,
      amount: "50.00",
      method: "CASH",
      receivedAt: "2026-08-20",
    });
    expect(created.status).toBe(201);
    if (created.status !== 201) return;

    const list = await handleListPayments(db, seed.sessionViewerA, {});
    expect(list.status).toBe(200);

    const record = await handleRecordPayment(db, seed.sessionViewerA, {
      invoiceId: seed.invoiceAId,
      amount: "10.00",
      method: "CASH",
      receivedAt: "2026-08-21",
    });
    expect(record.status).toBe(403);

    const reversed = await handleReversePayment(db, seed.sessionViewerA, created.body.payment.id, {});
    expect(reversed.status).toBe(403);

    const receipt = await handleGetPaymentReceipt(db, seed.sessionViewerA, created.body.payment.id, {});
    expect(receipt.status).toBe(200);
  });
});

describe("payment recording rules", () => {
  it("rejects draft, void, wrong invoice, zero, negative, overpayment, and currency mismatch", async () => {
    const seed = await seedIssuedInvoices();
    const draft = await handleRecordPayment(db, seed.sessionA, {
      invoiceId: seed.draftAId,
      amount: "10.00",
      method: "CASH",
      receivedAt: "2026-08-20",
    });
    expect(draft.status).toBe(409);

    await handleVoidInvoice(db, seed.sessionA, seed.invoiceAId);
    const againstVoid = await handleRecordPayment(db, seed.sessionA, {
      invoiceId: seed.invoiceAId,
      amount: "10.00",
      method: "CASH",
      receivedAt: "2026-08-20",
    });
    expect(againstVoid.status).toBe(409);

    const wrongOrg = await handleRecordPayment(db, seed.sessionA, {
      invoiceId: seed.invoiceBId,
      amount: "10.00",
      method: "CASH",
      receivedAt: "2026-08-20",
    });
    expect(wrongOrg.status).toBe(404);

    const missing = await handleRecordPayment(db, seed.sessionA, {
      invoiceId: "does-not-exist",
      amount: "10.00",
      method: "CASH",
      receivedAt: "2026-08-20",
    });
    expect(missing.status).toBe(404);

    const issuedB = await handleCreateInvoice(db, seed.sessionA, invoiceBody(seed.clientA.id, { number: "INV-PAY-A2" }));
    expect(issuedB.status).toBe(201);
    if (issuedB.status !== 201) return;
    await handleIssueInvoice(db, seed.sessionA, issuedB.body.invoice.id);

    const zero = await handleRecordPayment(db, seed.sessionA, {
      invoiceId: issuedB.body.invoice.id,
      amount: "0.00",
      method: "CASH",
      receivedAt: "2026-08-20",
    });
    expect(zero.status).toBe(400);

    const negative = await handleRecordPayment(db, seed.sessionA, {
      invoiceId: issuedB.body.invoice.id,
      amount: "-10.00",
      method: "CASH",
      receivedAt: "2026-08-20",
    });
    expect(negative.status).toBe(400);

    const over = await handleRecordPayment(db, seed.sessionA, {
      invoiceId: issuedB.body.invoice.id,
      amount: "150.01",
      method: "CASH",
      receivedAt: "2026-08-20",
    });
    expect(over.status).toBe(409);

    const mismatch = await handleRecordPayment(db, seed.sessionA, {
      invoiceId: issuedB.body.invoice.id,
      amount: "10.00",
      currency: "EUR",
      method: "CASH",
      receivedAt: "2026-08-20",
    });
    expect(mismatch.status).toBe(409);
  });

  it("applies partial, cumulative, and full payments from the ledger", async () => {
    const seed = await seedIssuedInvoices();
    const first = await handleRecordPayment(db, seed.sessionA, {
      invoiceId: seed.invoiceAId,
      amount: "50.00",
      method: "BANK_TRANSFER",
      receivedAt: "2026-08-20",
    });
    expect(first.status).toBe(201);
    if (first.status !== 201) return;

    let invoice = await handleGetInvoice(db, seed.sessionA, seed.invoiceAId);
    expect(invoice.status).toBe(200);
    if (invoice.status !== 200) return;
    expect(invoice.body.invoice.status).toBe("PARTIALLY_PAID");
    expect(invoice.body.invoice.displayStatus).toBe("PARTIALLY_PAID");
    expect(invoice.body.invoice.paidCents).toBe(5000);
    expect(invoice.body.invoice.balanceCents).toBe(10_000);

    const second = await handleRecordPayment(db, seed.sessionA, {
      invoiceId: seed.invoiceAId,
      amount: "30.00",
      method: "CARD",
      receivedAt: "2026-08-21",
    });
    expect(second.status).toBe(201);

    invoice = await handleGetInvoice(db, seed.sessionA, seed.invoiceAId);
    expect(invoice.status).toBe(200);
    if (invoice.status !== 200) return;
    expect(invoice.body.invoice.paidCents).toBe(8000);
    expect(invoice.body.invoice.balanceCents).toBe(7000);

    const third = await handleRecordPayment(db, seed.sessionA, {
      invoiceId: seed.invoiceAId,
      amount: "70.00",
      method: "CASH",
      receivedAt: "2026-08-22",
    });
    expect(third.status).toBe(201);
    if (third.status !== 201) return;

    invoice = await handleGetInvoice(db, seed.sessionA, seed.invoiceAId);
    expect(invoice.status).toBe(200);
    if (invoice.status !== 200) return;
    expect(invoice.body.invoice.status).toBe("PAID");
    expect(invoice.body.invoice.paidCents).toBe(15_000);
    expect(invoice.body.invoice.balanceCents).toBe(0);
    expect(JSON.stringify(invoice.body)).not.toContain(seed.orgA.id);

    const extra = await handleRecordPayment(db, seed.sessionA, {
      invoiceId: seed.invoiceAId,
      amount: "1.00",
      method: "CASH",
      receivedAt: "2026-08-23",
    });
    expect(extra.status).toBe(409);
  });

  it("reverses a payment and restores the invoice balance without deleting history", async () => {
    const seed = await seedIssuedInvoices();
    const created = await handleRecordPayment(db, seed.sessionA, {
      invoiceId: seed.invoiceAId,
      amount: "150.00",
      method: "BANK_TRANSFER",
      receivedAt: "2026-08-20",
    });
    expect(created.status).toBe(201);
    if (created.status !== 201) return;

    const reversed = await handleReversePayment(db, seed.sessionA, created.body.payment.id, {
      reason: "Entered twice",
    });
    expect(reversed.status).toBe(200);
    if (reversed.status !== 200) return;
    expect(reversed.body.payment.status).toBe("REVERSED");
    expect(reversed.body.payment.amountCents).toBe(15_000);

    const invoice = await handleGetInvoice(db, seed.sessionA, seed.invoiceAId);
    expect(invoice.status).toBe(200);
    if (invoice.status !== 200) return;
    expect(invoice.body.invoice.status).toBe("ISSUED");
    expect(invoice.body.invoice.paidCents).toBe(0);
    expect(invoice.body.invoice.balanceCents).toBe(15_000);

    const stillThere = await db.payment.findFirst({ where: { id: created.body.payment.id } });
    expect(stillThere?.status).toBe("REVERSED");
  });

  it("keeps the receipt snapshot after the live client name changes", async () => {
    const seed = await seedIssuedInvoices();
    const created = await handleRecordPayment(db, seed.sessionA, {
      invoiceId: seed.invoiceAId,
      amount: "40.00",
      method: "CHECK",
      receivedAt: "2026-08-20",
      notes: "Check 1044",
    });
    expect(created.status).toBe(201);
    if (created.status !== 201) return;

    const first = await handleGetPaymentReceipt(db, seed.sessionA, created.body.payment.id, { download: true });
    expect(first.status).toBe(200);
    if (first.status !== 200) return;
    expect(first.body.buffer.subarray(0, 5).toString()).toBe("%PDF-");

    const stored = await db.payment.findFirst({ where: { id: created.body.payment.id } });
    expect(stored).toBeTruthy();
    if (!stored) return;
    const expected = await renderPaymentReceiptPdf(
      receiptFromPayment({
        paymentId: stored.id,
        number: stored.number,
        status: stored.status,
        amountCents: stored.amountCents,
        currency: stored.currency,
        method: stored.method,
        receivedAt: stored.receivedAt,
        reference: stored.reference,
        notes: stored.notes,
        organizationName: stored.organizationName,
        clientName: stored.clientName,
        clientCompany: stored.clientCompany,
        invoiceId: stored.invoiceId,
        invoiceNumber: stored.invoiceNumber,
        invoiceTotalCents: stored.invoiceTotalCents,
        invoiceVersion: stored.invoiceVersion,
        recordedByName: stored.recordedByName,
        balanceAfterCents: stored.balanceAfterCents,
        reversedAt: stored.reversedAt,
        reversalReason: stored.reversalReason,
        createdAt: stored.createdAt,
      }),
    );
    expect(first.body.buffer.equals(expected)).toBe(true);

    await db.client.update({
      where: { id: seed.clientA.id },
      data: { name: "Renamed After Payment" },
    });
    const after = await handleGetPaymentReceipt(db, seed.sessionA, created.body.payment.id, {});
    expect(after.status).toBe(200);
    if (after.status !== 200) return;
    expect(after.body.buffer.equals(first.body.buffer)).toBe(true);

    const version = await db.invoiceVersion.findFirst({
      where: { invoiceId: seed.invoiceAId, version: 1 },
    });
    expect(version?.totalCents).toBe(15_000);
  });
});
