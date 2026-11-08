import { readFileSync } from "node:fs";
import path from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { PrismaClient } from "@prisma/client";
import { handleCreateContract } from "@/features/contracts/access";
import { handleGetContractPdf, responseLeaksDocument } from "@/features/documents/access";
import { pdfBrandFromOrg } from "@/features/organization/brand";
import { loadOrgBrand } from "@/features/organization/service";
import { pdfPageCount } from "@/features/documents/pdf-text";
import { renderContractPdf } from "@/features/documents/pdf";
import { documentModelFromSnapshot, documentPlainText, snapshotFromVersion } from "@/features/documents/snapshot";
import {
  handleCreateTemplate,
  handlePublishTemplate,
  handleReviseTemplate,
  handleUpdateTemplate,
} from "@/features/templates/access";
import { createTestDb, resetDb, seedTwoOrganizations } from "@/test/client-harness";

const SECRET = "SECRET_PDF_ORG_B";
const THIRTY = "Payment is due within 30 days.";
const FIFTEEN = "Payment is due within 15 days.";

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

async function seedPdfContracts() {
  const seed = await seedTwoOrganizations(db);
  const contractA = await db.contract.create({
    data: {
      organizationId: seed.orgA.id,
      clientId: seed.clientA.id,
      title: "Alpha Retainer",
      status: "DRAFT",
      currentVersion: 1,
      currency: "USD",
      valueCents: 150000,
    },
  });
  await db.contractVersion.create({
    data: {
      organizationId: seed.orgA.id,
      contractId: contractA.id,
      version: 1,
      title: "Alpha Retainer",
      body: THIRTY,
      valueCents: 150000,
      currency: "USD",
      startDate: new Date("2026-01-15T00:00:00.000Z"),
      clientName: "Client Alpha",
      clientCompany: "Alpha LLC",
      organizationName: "Northwind",
      templateVersion: 1,
    },
  });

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
  await db.contractVersion.create({
    data: {
      organizationId: seed.orgB.id,
      contractId: contractB.id,
      version: 1,
      title: SECRET,
      body: `${SECRET} body`,
      clientName: "Client Bravo Secret",
      organizationName: "Contoso",
    },
  });

  return {
    ...seed,
    contractA,
    contractB,
    sessionOwnerA: { ...seed.sessionOwnerA, organizationName: "Northwind" },
    sessionViewerA: { ...seed.sessionViewerA, organizationName: "Northwind" },
    sessionMemberA: { ...seed.sessionMemberA, organizationName: "Northwind" },
    sessionOwnerB: { ...seed.sessionOwnerB, organizationName: "Contoso" },
  };
}

describe("contract PDF tenant isolation", () => {
  it("does not let Organization A download Organization B's PDF", async () => {
    const seed = await seedPdfContracts();
    const result = await handleGetContractPdf(db, seed.sessionOwnerA, seed.contractB.id, {
      download: true,
    });
    expect(result.status).toBe(404);
    if (result.status === 200) return;
    expect(result.body).toEqual({ error: "Contract not found." });
    expect(responseLeaksDocument(result.body, SECRET)).toBe(false);
  });

  it("lets a viewer download their organization's PDF", async () => {
    const seed = await seedPdfContracts();
    const result = await handleGetContractPdf(db, seed.sessionViewerA, seed.contractA.id, {
      download: true,
    });
    expect(result.status).toBe(200);
    if (result.status !== 200) return;
    expect(result.body.contentType).toBe("application/pdf");
    expect(result.body.buffer.subarray(0, 5).toString()).toBe("%PDF-");
    const version = await db.contractVersion.findFirst({
      where: { contractId: seed.contractA.id, version: 1 },
    });
    expect(version?.body).toContain(THIRTY);
    const brand = pdfBrandFromOrg(await loadOrgBrand(db, seed.orgA.id));
    const fromSnapshot = await renderContractPdf(documentModelFromSnapshot(snapshotFromVersion(version!)), {
      brand,
    });
    expect(result.body.buffer.equals(fromSnapshot)).toBe(true);
  });

  it("rejects unauthenticated PDF access", async () => {
    const seed = await seedPdfContracts();
    const result = await handleGetContractPdf(db, null, seed.contractA.id, {});
    expect(result.status).toBe(401);
  });
});

describe("contract PDF snapshot integrity", () => {
  it("renders the stored contract snapshot after the live template changes", async () => {
    const seed = await seedTwoOrganizations(db);
    const session = { ...seed.sessionOwnerA, organizationName: "Northwind" };
    const createdTemplate = await handleCreateTemplate(db, session, {
      name: "Payment MSA",
      body: THIRTY,
    });
    expect(createdTemplate.status).toBe(201);
    if (createdTemplate.status !== 201) return;
    const templateId = createdTemplate.body.template.id;
    await handlePublishTemplate(db, session, templateId);

    const created = await handleCreateContract(db, session, {
      title: "Payment terms contract",
      clientId: seed.clientA.id,
      templateId,
    });
    expect(created.status).toBe(201);
    if (created.status !== 201) return;
    const contractId = created.body.contract.id;

    await handleReviseTemplate(db, session, templateId);
    await handleUpdateTemplate(db, session, templateId, {
      name: "Payment MSA",
      body: FIFTEEN,
    });
    await handlePublishTemplate(db, session, templateId);

    const before = await db.contract.findUnique({ where: { id: contractId } });
    const beforeVersion = await db.contractVersion.findFirst({ where: { contractId, version: 1 } });
    expect(beforeVersion?.body).toContain(THIRTY);
    expect(beforeVersion?.body).not.toContain(FIFTEEN);

    const pdf = await handleGetContractPdf(db, session, contractId, { download: true });
    expect(pdf.status).toBe(200);
    if (pdf.status !== 200) return;

    const after = await db.contract.findUnique({ where: { id: contractId } });
    const afterVersion = await db.contractVersion.findFirst({ where: { contractId, version: 1 } });
    expect(afterVersion?.body).toBe(beforeVersion?.body);
    expect(afterVersion?.body).toContain(THIRTY);
    expect(afterVersion?.body).not.toContain(FIFTEEN);
    expect(after?.updatedAt.getTime()).toBe(before?.updatedAt.getTime());
    expect(after?.currentVersion).toBe(before?.currentVersion);

    const fromStored = await renderContractPdf(documentModelFromSnapshot(snapshotFromVersion(afterVersion!)), {
      brand: pdfBrandFromOrg(await loadOrgBrand(db, seed.orgA.id)),
    });
    expect(pdf.body.buffer.equals(fromStored)).toBe(true);

    const ifLiveTemplate = await renderContractPdf(
      documentModelFromSnapshot({ ...snapshotFromVersion(afterVersion!), body: FIFTEEN }),
    );
    expect(pdf.body.buffer.equals(ifLiveTemplate)).toBe(false);
  });

  it("omits disabled builder clauses from the stored body and the PDF", async () => {
    const seed = await seedTwoOrganizations(db);
    const session = { ...seed.sessionOwnerA, organizationName: "Northwind" };
    const created = await handleCreateContract(db, session, {
      title: "Instance clause PDF",
      clientId: seed.clientA.id,
      builderSnapshot: {
        version: 1,
        mode: "custom",
        preamble: "PREAMBLE_INSTANCE_ONLY",
        extraParties: [],
        customVariables: {},
        clauses: [
          {
            id: "keep",
            source: "custom",
            key: "keep",
            title: "Keep me",
            body: "VISIBLE_CLAUSE_KEEP",
            enabled: true,
          },
          {
            id: "drop",
            source: "custom",
            key: "drop",
            title: "Drop me",
            body: "HIDDEN_CLAUSE_DROP",
            enabled: false,
          },
        ],
      },
    });
    expect(created.status).toBe(201);
    if (created.status !== 201) return;

    const version = await db.contractVersion.findFirst({
      where: { contractId: created.body.contract.id, version: 1 },
    });
    expect(version?.body).toContain("PREAMBLE_INSTANCE_ONLY");
    expect(version?.body).toContain("VISIBLE_CLAUSE_KEEP");
    expect(version?.body).not.toContain("HIDDEN_CLAUSE_DROP");

    const pdf = await handleGetContractPdf(db, session, created.body.contract.id, { download: true });
    expect(pdf.status).toBe(200);
    if (pdf.status !== 200) return;

    const fromStored = await renderContractPdf(documentModelFromSnapshot(snapshotFromVersion(version!)), {
      brand: pdfBrandFromOrg(await loadOrgBrand(db, seed.orgA.id)),
    });
    expect(pdf.body.buffer.equals(fromStored)).toBe(true);
    const plain = documentPlainText(documentModelFromSnapshot(snapshotFromVersion(version!)));
    expect(plain).toContain("VISIBLE_CLAUSE_KEEP");
    expect(plain).not.toContain("HIDDEN_CLAUSE_DROP");
    expect(plain).toContain("PREAMBLE_INSTANCE_ONLY");
  });

  it("does not write an audit log unless the PDF is downloaded", async () => {
    const seed = await seedPdfContracts();
    await handleGetContractPdf(db, seed.sessionOwnerA, seed.contractA.id, { download: false });
    const previewLogs = await db.auditLog.findMany({
      where: { entityId: seed.contractA.id, action: "contract.pdf_downloaded" },
    });
    expect(previewLogs).toHaveLength(0);

    await handleGetContractPdf(db, seed.sessionOwnerA, seed.contractA.id, { download: true });
    const downloadLogs = await db.auditLog.findMany({
      where: { entityId: seed.contractA.id, action: "contract.pdf_downloaded" },
    });
    expect(downloadLogs).toHaveLength(1);
  });

  it("document modules never import live templates", () => {
    const dir = path.join(process.cwd(), "src", "features", "documents");
    const files = [
      "access.ts",
      "service.ts",
      "snapshot.ts",
      "pdf.ts",
      "blocks.ts",
      "filename.ts",
      "fonts.ts",
      "pdf-text.ts",
    ];
    for (const file of files) {
      const source = readFileSync(path.join(dir, file), "utf8");
      expect(source, file).not.toMatch("features/templates");
    }
  });
});

describe("contract PDF layout", () => {
  it("fits a short agreement on one page and paginates a long one", async () => {
    const short = documentModelFromSnapshot({
      contractId: "c_short",
      version: 1,
      title: "One page",
      description: null,
      body: THIRTY,
      valueCents: null,
      currency: "USD",
      startDate: null,
      endDate: null,
      paymentTerms: null,
      clientName: "Client Alpha",
      clientCompany: null,
      organizationName: "Northwind",
      templateVersion: null,
      generatedAt: new Date("2026-03-01T00:00:00.000Z"),
      isImmutable: false,
    });
    const shortPdf = await renderContractPdf(short);
    expect(pdfPageCount(shortPdf)).toBe(1);

    const twoBody = Array.from({ length: 12 }, (_, i) => `Heading ${i + 1}\n${"Long clause text. ".repeat(40)}`).join(
      "\n\n",
    );
    const two = documentModelFromSnapshot({ ...short, contractId: "c_two", title: "Two page", body: twoBody });
    const twoPdf = await renderContractPdf(two);
    expect(pdfPageCount(twoPdf)).toBeGreaterThanOrEqual(2);

    const longBody = Array.from(
      { length: 90 },
      (_, i) => `Heading ${i + 1}\n${"Long clause text spanning many lines. ".repeat(36)}`,
    ).join("\n\n");
    const long = documentModelFromSnapshot({ ...short, contractId: "c_long", title: "Twenty page", body: longBody });
    const longPdf = await renderContractPdf(long);
    expect(pdfPageCount(longPdf)).toBeGreaterThanOrEqual(20);
    expect(longPdf.subarray(0, 5).toString()).toBe("%PDF-");
  }, 20_000);

  it("keeps long names, addresses, tables, currency, dates, and special characters from the snapshot", async () => {
    const longName = "A".repeat(80);
    const longAddress = "1600 Extremely-Long-Named Boulevard of the Republic, Suite 2400-B, North District";
    const model = documentModelFromSnapshot({
      contractId: "c_layout",
      version: 3,
      title: `Agreement — ${longName}`,
      description: "José García & Co. · “quoted” · € retainers",
      body: [
        THIRTY,
        "",
        "Address",
        longAddress,
        "",
        "| Item | Amount |",
        "| --- | --- |",
        "| Retainer | $1,500.00 |",
        "",
        "[signature: Authorized signatory]",
      ].join("\n"),
      valueCents: 150000,
      currency: "USD",
      startDate: new Date("2026-01-15T00:00:00.000Z"),
      endDate: new Date("2026-12-31T00:00:00.000Z"),
      paymentTerms: "Net 30",
      clientName: longName,
      clientCompany: "Alpha LLC",
      organizationName: "Northwind Partners LLP",
      templateVersion: 1,
      generatedAt: new Date("2026-03-01T00:00:00.000Z"),
      isImmutable: true,
    });
    const pdf = await renderContractPdf(model);
    expect(pdf.subarray(0, 5).toString()).toBe("%PDF-");
    expect(documentPlainText(model)).toContain(THIRTY);
    expect(documentPlainText(model)).toContain(longAddress);
    expect(documentPlainText(model)).toContain("1,500.00");
    expect(documentPlainText(model)).toContain("Net 30");
    expect(documentPlainText(model)).toContain("José García");
    const fromSame = await renderContractPdf(model);
    expect(pdf.equals(fromSame)).toBe(true);
    expect(pdfPageCount(pdf)).toBeGreaterThanOrEqual(1);
  });

  it("brands future PDFs from the snapshot, including services tables and the disclaimer", async () => {
    const model = documentModelFromSnapshot({
      contractId: "c_branded",
      version: 1,
      title: "Web development agreement",
      description: null,
      body: [
        "## Parties",
        "Provider at 1 Harbor Way, Boston.",
        "",
        "| Service | Description | Quantity | Rate | Total |",
        "| --- | --- | ---: | ---: | ---: |",
        "| Design | Homepage | 1 | $4,000.00 | $4,000.00 |",
        "",
        "[signature:Provider]",
        "",
        "[signature:Client]",
      ].join("\n"),
      valueCents: 400000,
      currency: "USD",
      startDate: null,
      endDate: null,
      paymentTerms: null,
      clientName: "Client Alpha",
      clientCompany: "Alpha LLC",
      organizationName: "Northwind",
      templateVersion: 1,
      generatedAt: new Date("2026-03-01T00:00:00.000Z"),
      isImmutable: false,
    });
    const branded = await renderContractPdf(model, {
      brand: { brandColor: "#2A4638", contactLines: ["hello@northwind.test"] },
    });
    const unbranded = await renderContractPdf(model);
    const text = documentPlainText(model);
    expect(text).toContain("1 Harbor Way");
    expect(text).toContain("Homepage");
    expect(text).toContain("$4,000.00");
    expect(branded.subarray(0, 5).toString()).toBe("%PDF-");
    expect(branded.equals(unbranded)).toBe(false);
    expect(pdfPageCount(branded)).toBeGreaterThanOrEqual(1);
  });

  it("applies a background texture to future PDFs without failing on invalid bytes", async () => {
    const model = documentModelFromSnapshot({
      contractId: "c_texture",
      version: 1,
      title: "Texture MSA",
      description: null,
      body: "## Parties\nProvider and client.\n\n[signature:Client]",
      valueCents: 10000,
      currency: "USD",
      startDate: null,
      endDate: null,
      paymentTerms: null,
      clientName: "Client Alpha",
      clientCompany: "Alpha LLC",
      organizationName: "Northwind",
      templateVersion: 1,
      generatedAt: new Date("2026-03-01T00:00:00.000Z"),
      isImmutable: false,
    });
    const pixel = Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
      "base64",
    );
    const withTexture = await renderContractPdf(model, { brand: { textureBytes: pixel } });
    const without = await renderContractPdf(model);
    const withJunk = await renderContractPdf(model, { brand: { textureBytes: Buffer.from("not-an-image") } });
    expect(withTexture.subarray(0, 5).toString()).toBe("%PDF-");
    expect(withTexture.equals(without)).toBe(false);
    expect(withJunk.subarray(0, 5).toString()).toBe("%PDF-");
  });
});
