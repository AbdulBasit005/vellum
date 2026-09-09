import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { PrismaClient } from "@prisma/client";
import {
  handleCreateInvoice,
  handleGetInvoice,
  handleGetInvoicePdf,
  handleIssueInvoice,
  handleListInvoices,
  handleUpdateInvoice,
  handleVoidInvoice,
  responseLeaksInvoice,
} from "@/features/invoices/access";
import { renderInvoicePdf } from "@/features/invoices/pdf";
import { snapshotFromVersion } from "@/features/invoices/snapshot";
import { createTestDb, resetDb, seedTwoOrganizations } from "@/test/client-harness";

const SECRET = "INV-B-SECRET";
const SECRET_NOTE = "SECRET_INVOICE_ORG_B";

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

function lines(overrides?: Record<string, unknown>) {
  return {
    currency: "USD",
    dueAt: "2027-12-31",
    notes: "Net 15",
    paymentTerms: "Due on receipt",
    discount: "10.00",
    taxPercent: "20",
    taxLabel: "VAT",
    lines: [
      { description: "Design", quantity: "1", unitPrice: "100.00" },
      { description: "Hours", quantity: "2.5", unitPrice: "150.00" },
    ],
    ...overrides,
  };
}

async function seedInvoices() {
  const seed = await seedTwoOrganizations(db);
  const sessionA = { ...seed.sessionOwnerA, organizationName: "Northwind" };
  const sessionB = { ...seed.sessionOwnerB, organizationName: "Contoso" };
  const sessionViewerA = { ...seed.sessionViewerA, organizationName: "Northwind" };

  const createdA = await handleCreateInvoice(db, sessionA, {
    clientId: seed.clientA.id,
    number: "INV-A-1001",
    ...lines(),
  });
  expect(createdA.status).toBe(201);
  if (createdA.status !== 201) throw new Error("create A failed");

  const createdB = await handleCreateInvoice(db, sessionB, {
    clientId: seed.clientB.id,
    number: SECRET,
    ...lines({ notes: SECRET_NOTE }),
  });
  expect(createdB.status).toBe(201);
  if (createdB.status !== 201) throw new Error("create B failed");

  return {
    ...seed,
    sessionA,
    sessionB,
    sessionViewerA,
    invoiceAId: createdA.body.invoice.id,
    invoiceBId: createdB.body.invoice.id,
  };
}

describe("invoice calculations via create", () => {
  it("stores integer subtotal, discount, tax, and total", async () => {
    const seed = await seedTwoOrganizations(db);
    const session = { ...seed.sessionOwnerA, organizationName: "Northwind" };
    const created = await handleCreateInvoice(db, session, {
      clientId: seed.clientA.id,
      ...lines({ currency: "EUR" }),
    });
    expect(created.status).toBe(201);
    if (created.status !== 201) return;
    expect(created.body.invoice.currency).toBe("EUR");
    expect(created.body.invoice.subtotalCents).toBe(47_500);
    expect(created.body.invoice.discountCents).toBe(1000);
    expect(created.body.invoice.taxCents).toBe(9300);
    expect(created.body.invoice.totalCents).toBe(55_800);
    expect(JSON.stringify(created.body)).not.toContain(seed.orgA.id);
  });
});

describe("invoice tenant isolation", () => {
  it("does not list or return Organization B invoices to Organization A", async () => {
    const seed = await seedInvoices();
    const list = await handleListInvoices(db, seed.sessionA, {});
    expect(list.status).toBe(200);
    if (list.status !== 200) return;
    expect(list.body.items.some((item: { number: string }) => item.number === SECRET)).toBe(false);
    expect(responseLeaksInvoice(list.body, SECRET)).toBe(false);
    expect(responseLeaksInvoice(list.body, SECRET_NOTE)).toBe(false);
    expect(JSON.stringify(list.body)).not.toContain(seed.orgB.id);

    const missing = await handleGetInvoice(db, seed.sessionA, seed.invoiceBId);
    expect(missing.status).toBe(404);
    expect(responseLeaksInvoice(missing.body, SECRET)).toBe(false);
    expect(JSON.stringify(missing.body)).not.toContain(seed.orgB.id);
  });

  it("rejects invalid clients and contracts from another organization", async () => {
    const seed = await seedInvoices();
    const badClient = await handleCreateInvoice(db, seed.sessionA, {
      clientId: seed.clientB.id,
      ...lines(),
    });
    expect(badClient.status).toBe(404);
    expect(responseLeaksInvoice(badClient.body, SECRET)).toBe(false);

    const contractB = await db.contract.create({
      data: {
        organizationId: seed.orgB.id,
        clientId: seed.clientB.id,
        title: SECRET,
        status: "DRAFT",
        currentVersion: 1,
        currency: "USD",
      },
    });
    const badContract = await handleCreateInvoice(db, seed.sessionA, {
      clientId: seed.clientA.id,
      contractId: contractB.id,
      ...lines(),
    });
    expect(badContract.status).toBe(404);
    expect(responseLeaksInvoice(badContract.body, SECRET)).toBe(false);
  });

  it("rejects a contract that belongs to a different client in the same org", async () => {
    const seed = await seedTwoOrganizations(db);
    const session = { ...seed.sessionOwnerA, organizationName: "Northwind" };
    const otherClient = await db.client.create({
      data: {
        organizationId: seed.orgA.id,
        name: "Other Client",
        status: "ACTIVE",
      },
    });
    const contract = await db.contract.create({
      data: {
        organizationId: seed.orgA.id,
        clientId: otherClient.id,
        title: "Other MSA",
        status: "DRAFT",
        currentVersion: 1,
        currency: "USD",
      },
    });
    const result = await handleCreateInvoice(db, session, {
      clientId: seed.clientA.id,
      contractId: contract.id,
      ...lines(),
    });
    expect(result.status).toBe(409);
  });
});

describe("invoice permissions and numbering", () => {
  it("lets a viewer read but not create, edit, issue, or void", async () => {
    const seed = await seedInvoices();
    const list = await handleListInvoices(db, seed.sessionViewerA, {});
    expect(list.status).toBe(200);

    const create = await handleCreateInvoice(db, seed.sessionViewerA, {
      clientId: seed.clientA.id,
      ...lines(),
    });
    expect(create.status).toBe(403);

    const update = await handleUpdateInvoice(db, seed.sessionViewerA, seed.invoiceAId, {
      clientId: seed.clientA.id,
      ...lines({ notes: "viewer edit" }),
    });
    expect(update.status).toBe(403);

    const issue = await handleIssueInvoice(db, seed.sessionViewerA, seed.invoiceAId);
    expect(issue.status).toBe(403);

    const voided = await handleVoidInvoice(db, seed.sessionViewerA, seed.invoiceAId);
    expect(voided.status).toBe(403);
  });

  it("rejects a duplicate invoice number in the same organization", async () => {
    const seed = await seedInvoices();
    const duplicate = await handleCreateInvoice(db, seed.sessionA, {
      clientId: seed.clientA.id,
      number: "INV-A-1001",
      ...lines(),
    });
    expect(duplicate.status).toBe(409);
    expect(duplicate.body).toEqual({ error: "That invoice number is already in use." });
  });
});

describe("invoice lifecycle and snapshot PDF", () => {
  it("makes issued invoices immutable and keeps the PDF snapshot after client edits", async () => {
    const seed = await seedInvoices();
    const draftPdf = await handleGetInvoicePdf(db, seed.sessionA, seed.invoiceAId, {});
    expect(draftPdf.status).toBe(404);

    const issued = await handleIssueInvoice(db, seed.sessionA, seed.invoiceAId);
    expect(issued.status).toBe(200);
    if (issued.status !== 200) return;
    expect(issued.body.invoice.status).toBe("ISSUED");
    expect(issued.body.invoice.displayStatus).toBe("ISSUED");

    const mutate = await handleUpdateInvoice(db, seed.sessionA, seed.invoiceAId, {
      clientId: seed.clientA.id,
      ...lines({ notes: "silent rewrite", discount: "0" }),
    });
    expect(mutate.status).toBe(409);

    const firstPdf = await handleGetInvoicePdf(db, seed.sessionA, seed.invoiceAId, { download: true });
    expect(firstPdf.status).toBe(200);
    if (firstPdf.status !== 200) return;
    expect(firstPdf.body.buffer.subarray(0, 5).toString()).toBe("%PDF-");

    const stored = await db.invoiceVersion.findFirst({
      where: { invoiceId: seed.invoiceAId, version: 1 },
    });
    expect(stored).toBeTruthy();
    if (!stored) return;
    const fromSnapshot = await renderInvoicePdf(snapshotFromVersion(stored));
    expect(firstPdf.body.buffer.equals(fromSnapshot)).toBe(true);

    await db.client.update({
      where: { id: seed.clientA.id },
      data: { name: "Renamed After Issue" },
    });
    const afterRename = await handleGetInvoicePdf(db, seed.sessionA, seed.invoiceAId, { download: true });
    expect(afterRename.status).toBe(200);
    if (afterRename.status !== 200) return;
    expect(afterRename.body.buffer.equals(firstPdf.body.buffer)).toBe(true);
    expect(afterRename.body.buffer.includes(Buffer.from("Renamed After Issue"))).toBe(false);

    const viewerPdf = await handleGetInvoicePdf(db, seed.sessionViewerA, seed.invoiceAId, {});
    expect(viewerPdf.status).toBe(200);

    const voided = await handleVoidInvoice(db, seed.sessionA, seed.invoiceAId);
    expect(voided.status).toBe(200);
    if (voided.status !== 200) return;
    expect(voided.body.invoice.status).toBe("VOID");

    const afterVoid = await handleGetInvoicePdf(db, seed.sessionA, seed.invoiceAId, {});
    expect(afterVoid.status).toBe(200);
    if (afterVoid.status !== 200) return;
    expect(afterVoid.body.buffer.equals(firstPdf.body.buffer)).toBe(true);

    const logs = await db.auditLog.findMany({
      where: { entityId: seed.invoiceAId },
      select: { action: true },
    });
    expect(logs.map((item) => item.action)).toEqual(
      expect.arrayContaining([
        "invoice.created",
        "invoice.issued",
        "invoice.pdf_downloaded",
        "invoice.voided",
      ]),
    );
  });

  it("prints bank account details on issued invoices and keeps them after org bank changes", async () => {
    const seed = await seedTwoOrganizations(db);
    const session = { ...seed.sessionOwnerA, organizationName: "Northwind" };
    const created = await handleCreateInvoice(db, session, {
      clientId: seed.clientA.id,
      ...lines({
        bankAccountName: "Northwind Studio",
        bankName: "Harbor Bank",
        bankAccountNumber: "99887766",
        bankIban: "GB00TEST99887766",
      }),
    });
    expect(created.status).toBe(201);
    if (created.status !== 201) return;

    const issued = await handleIssueInvoice(db, session, created.body.invoice.id);
    expect(issued.status).toBe(200);

    const stored = await db.invoiceVersion.findFirst({
      where: { invoiceId: created.body.invoice.id, version: 1 },
    });
    expect(stored?.bankAccountNumber).toBe("99887766");
    expect(stored?.bankName).toBe("Harbor Bank");
    expect(stored?.bankAccountName).toBe("Northwind Studio");
    if (!stored) return;

    const withBank = await renderInvoicePdf(snapshotFromVersion(stored));
    const withoutBank = await renderInvoicePdf(
      snapshotFromVersion({
        ...stored,
        bankName: null,
        bankAccountName: null,
        bankAccountNumber: null,
        bankIban: null,
        bankSwiftOrBic: null,
      }),
    );
    expect(withBank.subarray(0, 5).toString()).toBe("%PDF-");
    expect(withBank.equals(withoutBank)).toBe(false);

    const pdf = await handleGetInvoicePdf(db, session, created.body.invoice.id, { download: true });
    expect(pdf.status).toBe(200);
    if (pdf.status !== 200) return;
    expect(pdf.body.buffer.equals(withBank)).toBe(true);

    await db.organization.update({
      where: { id: seed.orgA.id },
      data: { bankAccountNumber: "CHANGED-AFTER-ISSUE", bankName: "Other Bank" },
    });
    const afterOrgChange = await handleGetInvoicePdf(db, session, created.body.invoice.id, {});
    expect(afterOrgChange.status).toBe(200);
    if (afterOrgChange.status !== 200) return;
    expect(afterOrgChange.body.buffer.equals(pdf.body.buffer)).toBe(true);

    const versionAfter = await db.invoiceVersion.findFirst({
      where: { invoiceId: created.body.invoice.id, version: 1 },
    });
    expect(versionAfter?.bankAccountNumber).toBe("99887766");
  });

  it("computes overdue for issued invoices past due", async () => {
    const seed = await seedTwoOrganizations(db);
    const session = { ...seed.sessionOwnerA, organizationName: "Northwind" };
    const created = await handleCreateInvoice(db, session, {
      clientId: seed.clientA.id,
      ...lines({ dueAt: "2020-01-01" }),
    });
    expect(created.status).toBe(201);
    if (created.status !== 201) return;
    await handleIssueInvoice(db, session, created.body.invoice.id);
    const loaded = await handleGetInvoice(db, session, created.body.invoice.id);
    expect(loaded.status).toBe(200);
    if (loaded.status !== 200) return;
    expect(loaded.body.invoice.status).toBe("ISSUED");
    expect(loaded.body.invoice.displayStatus).toBe("OVERDUE");

    const overdue = await handleListInvoices(db, session, { status: "OVERDUE" });
    expect(overdue.status).toBe(200);
    if (overdue.status !== 200) return;
    expect(overdue.body.items.some((item: { id: string }) => item.id === created.body.invoice.id)).toBe(true);
  });

  it("does not let Organization A download Organization B's invoice PDF", async () => {
    const seed = await seedInvoices();
    await handleIssueInvoice(db, seed.sessionB, seed.invoiceBId);
    const result = await handleGetInvoicePdf(db, seed.sessionA, seed.invoiceBId, { download: true });
    expect(result.status).toBe(404);
    expect(responseLeaksInvoice(result.body, SECRET)).toBe(false);
    expect(responseLeaksInvoice(result.body, SECRET_NOTE)).toBe(false);
    expect(JSON.stringify(result.body)).not.toContain(seed.orgB.id);
  });

  it("rejects unauthenticated PDF access", async () => {
    const seed = await seedInvoices();
    await handleIssueInvoice(db, seed.sessionA, seed.invoiceAId);
    const result = await handleGetInvoicePdf(db, null, seed.invoiceAId, {});
    expect(result.status).toBe(401);
  });
});
