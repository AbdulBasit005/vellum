import { readFileSync } from "node:fs";
import path from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { PrismaClient } from "@prisma/client";
import {
  handleCreateContract,
  handleIssueContract,
  handleReviseContract,
  handleUpdateContract,
} from "@/features/contracts/access";
import { handleGetPortalPdf, handleAcceptPortal, handleCreateSigningRequest, handleRevokeSigningRequest, responseLeaksPortal } from "@/features/portal/access";
import { handleCompleteSignature, handleGetSignedContractPdf, toPublicEvidence } from "@/features/signatures/access";
import { parseEvidenceJson } from "@/features/signatures/evidence";
import { saveOrganizationTexture } from "@/features/organization/service";
import { sha256Hex } from "@/lib/hash";
import {
  handleCreateTemplate,
  handlePublishTemplate,
  handleReviseTemplate,
  handleUpdateTemplate,
} from "@/features/templates/access";
import { createTestDb, resetDb, seedTwoOrganizations } from "@/test/client-harness";

const SECRET = "SECRET_SIGN_ORG_B";
const THIRTY = "Payment is due within 30 days.";
const FIFTEEN = "Payment is due within 15 days.";
const META = { ipAddress: "203.0.113.10", userAgent: "VellumSignatureTest/1.0" };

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

async function seedIssued() {
  const seed = await seedTwoOrganizations(db);
  const sessionA = { ...seed.sessionOwnerA, organizationName: "Northwind" };
  const sessionB = { ...seed.sessionOwnerB, organizationName: "Contoso" };

  const createdA = await handleCreateContract(db, sessionA, {
    title: "Alpha Signature MSA",
    clientId: seed.clientA.id,
    body: `${THIRTY}\n\n[signature: Client]`,
  });
  expect(createdA.status).toBe(201);
  if (createdA.status !== 201) throw new Error("create A failed");
  await handleIssueContract(db, sessionA, createdA.body.contract.id);

  const createdB = await handleCreateContract(db, sessionB, {
    title: SECRET,
    clientId: seed.clientB.id,
    body: `${SECRET}\n\n[signature: Client]`,
  });
  expect(createdB.status).toBe(201);
  if (createdB.status !== 201) throw new Error("create B failed");
  await handleIssueContract(db, sessionB, createdB.body.contract.id);

  return {
    ...seed,
    sessionA,
    sessionB,
    sessionViewerA: { ...seed.sessionViewerA, organizationName: "Northwind" },
    contractAId: createdA.body.contract.id,
    contractBId: createdB.body.contract.id,
  };
}

async function inviteAndAccept(session: { userId: string; organizationId: string; role: string; organizationName?: string }, contractId: string) {
  const created = await handleCreateSigningRequest(db, session, contractId, {
    signerName: "Client Alpha",
    signerEmail: "alpha@northwind.test",
  });
  expect(created.status).toBe(201);
  if (created.status !== 201) throw new Error("invite failed");
  const token = created.body.portalPath.replace("/review/", "");
  const accepted = await handleAcceptPortal(db, token);
  expect(accepted.status).toBe(200);
  return { token, invitation: created.body.invitation };
}

describe("digital signature isolation", () => {
  it("does not let Organization A download Organization B's signed PDF", async () => {
    const seed = await seedIssued();
    const created = await handleCreateSigningRequest(db, seed.sessionB, seed.contractBId, {
      signerName: "Client Bravo Secret",
      signerEmail: "bravo@contoso.test",
    });
    expect(created.status).toBe(201);
    if (created.status !== 201) return;
    const token = created.body.portalPath.replace("/review/", "");
    await handleAcceptPortal(db, token);
    const signed = await handleCompleteSignature(
      db,
      token,
      { typedName: "Client Bravo Secret", consent: true },
      META,
    );
    expect(signed.status).toBe(200);

    const result = await handleGetSignedContractPdf(db, seed.sessionA, seed.contractBId, { download: true });
    expect(result.status).toBe(404);
    expect(responseLeaksPortal(result.body, SECRET)).toBe(false);
    expect(JSON.stringify(result.body)).not.toContain(seed.orgB.id);
  });

  it("rejects a guessed token and a viewer sending invitations", async () => {
    const seed = await seedIssued();
    const missing = await handleCompleteSignature(
      db,
      "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
      { typedName: "Client Alpha", consent: true },
      META,
    );
    expect(missing.status).toBe(409);
    expect(responseLeaksPortal(missing.body, SECRET)).toBe(false);

    const viewerInvite = await handleCreateSigningRequest(db, seed.sessionViewerA, seed.contractAId, {
      signerName: "Client Alpha",
      signerEmail: "alpha@northwind.test",
    });
    expect(viewerInvite.status).toBe(403);
  });
});

describe("digital signature lifecycle", () => {
  it("lets the named signer consent and sign the pinned issued PDF", async () => {
    const seed = await seedIssued();
    const { token } = await inviteAndAccept(seed.sessionA, seed.contractAId);
    const unsigned = await handleGetPortalPdf(db, token, {});
    expect(unsigned.status).toBe(200);
    if (unsigned.status !== 200) return;

    const signed = await handleCompleteSignature(
      db,
      token,
      { typedName: "Client Alpha", consent: true },
      META,
    );
    expect(signed.status).toBe(200);
    if (signed.status !== 200) return;
    expect(signed.body.review.invitationStatus).toBe("COMPLETED");
    expect(signed.body.review.canSign).toBe(false);
    expect(JSON.stringify(signed.body)).not.toContain(seed.orgA.id);
    expect(JSON.stringify(signed.body)).not.toContain("tokenHash");
    expect(JSON.stringify(signed.body)).not.toContain(META.ipAddress);

    const pdf = await handleGetPortalPdf(db, token, { download: true });
    expect(pdf.status).toBe(200);
    if (pdf.status !== 200) return;
    expect(pdf.body.buffer.subarray(0, 5).toString()).toBe("%PDF-");
    expect(pdf.body.buffer.equals(unsigned.body.buffer)).toBe(false);
    expect(pdf.body.filename).toContain("signed");

    const record = await db.signedDocument.findFirst({ where: { contractId: seed.contractAId } });
    expect(record).toBeTruthy();
    if (!record) return;
    expect(Buffer.from(record.pdfBytes).equals(pdf.body.buffer)).toBe(true);
    expect(record.signedDocumentSha256).toBe(sha256Hex(pdf.body.buffer));
    expect(record.sourceDocumentSha256).toBe(sha256Hex(unsigned.body.buffer));
    expect(record.issuedVersion).toBe(1);

    const evidence = parseEvidenceJson(record.evidenceJson);
    expect(evidence.ipAddress).toBe(META.ipAddress);
    expect(evidence.userAgent).toBe(META.userAgent);
    expect(evidence.issuedVersion).toBe(1);
    expect(toPublicEvidence(record.evidenceJson).ipAddress).toBeUndefined();

    const version = await db.contractVersion.findFirst({
      where: { contractId: seed.contractAId, version: 1 },
    });
    expect(version?.body).toContain(THIRTY);
    expect(version?.isSignedSnapshot).toBe(false);
    expect(version?.isImmutable).toBe(true);

    const orgPdf = await handleGetSignedContractPdf(db, seed.sessionA, seed.contractAId, { download: true });
    expect(orgPdf.status).toBe(200);
    if (orgPdf.status !== 200) return;
    expect(orgPdf.body.buffer.equals(pdf.body.buffer)).toBe(true);

    const logs = await db.auditLog.findMany({
      where: { entityId: seed.contractAId },
      select: { action: true },
    });
    const actions = logs.map((item) => item.action);
    expect(actions).toEqual(expect.arrayContaining([
      "signing_request.created",
      "signing_request.sent",
      "signing_request.viewed",
      "signing_request.accepted",
      "signing_request.consented",
      "signature.started",
      "signature.completed",
    ]));
  });

  it("rejects invalid, expired, revoked, unsigned, duplicate, and unnamed attempts", async () => {
    const seed = await seedIssued();
    const created = await handleCreateSigningRequest(db, seed.sessionA, seed.contractAId, {
      signerName: "Client Alpha",
      signerEmail: "alpha@northwind.test",
    });
    expect(created.status).toBe(201);
    if (created.status !== 201) return;
    const token = created.body.portalPath.replace("/review/", "");

    const beforeAccept = await handleCompleteSignature(
      db,
      token,
      { typedName: "Client Alpha", consent: true },
      META,
    );
    expect(beforeAccept.status).toBe(409);

    await handleAcceptPortal(db, token);

    const missingConsent = await handleCompleteSignature(db, token, { typedName: "Client Alpha" }, META);
    expect(missingConsent.status).toBe(400);

    const wrongName = await handleCompleteSignature(
      db,
      token,
      { typedName: "Someone Else", consent: true },
      META,
    );
    expect(wrongName.status).toBe(409);

    const first = await handleCompleteSignature(
      db,
      token,
      { typedName: "Client Alpha", consent: true },
      META,
    );
    expect(first.status).toBe(200);

    const duplicate = await handleCompleteSignature(
      db,
      token,
      { typedName: "Client Alpha", consent: true },
      META,
    );
    expect(duplicate.status).toBe(409);

    const other = await handleCreateSigningRequest(db, seed.sessionA, seed.contractAId, {
      signerName: "Client Alpha",
      signerEmail: "second@northwind.test",
    });
    expect(other.status).toBe(201);
    if (other.status !== 201) return;
    const token2 = other.body.portalPath.replace("/review/", "");
    await db.signingRequest.update({
      where: { id: other.body.invitation.id },
      data: { expiresAt: new Date(Date.now() - 60_000) },
    });
    const expired = await handleCompleteSignature(
      db,
      token2,
      { typedName: "Client Alpha", consent: true },
      META,
    );
    expect(expired.status).toBe(409);

    const third = await handleCreateSigningRequest(db, seed.sessionA, seed.contractAId, {
      signerName: "Client Alpha",
      signerEmail: "third@northwind.test",
    });
    expect(third.status).toBe(201);
    if (third.status !== 201) return;
    await handleRevokeSigningRequest(db, seed.sessionA, seed.contractAId, third.body.invitation.id);
    const revoked = await handleCompleteSignature(
      db,
      third.body.portalPath.replace("/review/", ""),
      { typedName: "Client Alpha", consent: true },
      META,
    );
    expect(revoked.status).toBe(409);
  });

  it("rejects a tampered snapshot and a signing request pointed at the wrong version", async () => {
    const seed = await seedIssued();
    const { token, invitation } = await inviteAndAccept(seed.sessionA, seed.contractAId);

    await db.contractVersion.updateMany({
      where: { contractId: seed.contractAId, version: 1 },
      data: { body: FIFTEEN },
    });
    const tampered = await handleCompleteSignature(
      db,
      token,
      { typedName: "Client Alpha", consent: true },
      META,
    );
    expect(tampered.status).toBe(409);
    expect(JSON.stringify(tampered.body)).toMatch(/issued snapshot|no longer valid/i);

    await db.contractVersion.updateMany({
      where: { contractId: seed.contractAId, version: 1 },
      data: { body: `${THIRTY}\n\n[signature: Client]` },
    });
    await db.signingRequest.update({
      where: { id: invitation.id },
      data: { issuedVersion: 99 },
    });
    const wrongVersion = await handleCompleteSignature(
      db,
      token,
      { typedName: "Client Alpha", consent: true },
      META,
    );
    expect(wrongVersion.status).toBe(409);
  });
});

describe("digital signature snapshot integrity", () => {
  it("is unaffected by later template, draft, or version changes", async () => {
    const seed = await seedIssued();
    const template = await handleCreateTemplate(db, seed.sessionA, {
      name: "MSA",
      body: "Original published body",
    });
    expect(template.status).toBe(201);
    if (template.status !== 201) return;
    await handlePublishTemplate(db, seed.sessionA, template.body.template.id);

    const { token } = await inviteAndAccept(seed.sessionA, seed.contractAId);
    const signed = await handleCompleteSignature(
      db,
      token,
      { typedName: "Client Alpha", consent: true },
      META,
    );
    expect(signed.status).toBe(200);
    if (signed.status !== 200) return;

    const before = await handleGetPortalPdf(db, token, {});
    expect(before.status).toBe(200);
    if (before.status !== 200) return;
    const beforeHash = sha256Hex(before.body.buffer);

    await handleReviseTemplate(db, seed.sessionA, template.body.template.id);
    await handleUpdateTemplate(db, seed.sessionA, template.body.template.id, {
      name: "MSA",
      body: "Changed live template",
    });

    const otherDraft = await handleCreateContract(db, seed.sessionA, {
      title: "Unrelated draft",
      clientId: seed.clientA.id,
      body: FIFTEEN,
    });
    expect(otherDraft.status).toBe(201);

    const revised = await handleReviseContract(db, seed.sessionA, seed.contractAId);
    expect(revised.status).toBe(200);
    await handleUpdateContract(db, seed.sessionA, seed.contractAId, {
      title: "Alpha Signature MSA",
      clientId: seed.clientA.id,
      body: FIFTEEN,
    });

    const after = await handleGetPortalPdf(db, token, {});
    expect(after.status).toBe(200);
    if (after.status !== 200) return;
    expect(sha256Hex(after.body.buffer)).toBe(beforeHash);
    expect(after.body.buffer.equals(before.body.buffer)).toBe(true);

    const v1 = await db.contractVersion.findFirst({ where: { contractId: seed.contractAId, version: 1 } });
    const v2 = await db.contractVersion.findFirst({ where: { contractId: seed.contractAId, version: 2 } });
    expect(v1?.body).toContain(THIRTY);
    expect(v2?.body).toContain(FIFTEEN);
    expect(v1?.isSignedSnapshot).toBe(false);
  });

  it("does not rewrite stored signed PDF bytes when a background texture is added later", async () => {
    const seed = await seedIssued();
    const { token } = await inviteAndAccept(seed.sessionA, seed.contractAId);
    const signed = await handleCompleteSignature(
      db,
      token,
      { typedName: "Client Alpha", consent: true },
      META,
    );
    expect(signed.status).toBe(200);
    if (signed.status !== 200) return;

    const before = await handleGetPortalPdf(db, token, {});
    expect(before.status).toBe(200);
    if (before.status !== 200) return;
    const beforeHash = sha256Hex(before.body.buffer);

    const pixel = Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
      "base64",
    );
    await saveOrganizationTexture(db, {
      organizationId: seed.orgA.id,
      actorUserId: seed.ownerA.id,
      file: { bytes: pixel, contentType: "image/png" },
    });

    const after = await handleGetPortalPdf(db, token, {});
    expect(after.status).toBe(200);
    if (after.status !== 200) return;
    expect(sha256Hex(after.body.buffer)).toBe(beforeHash);

    const orgPdf = await handleGetSignedContractPdf(db, seed.sessionA, seed.contractAId, {});
    expect(orgPdf.status).toBe(200);
    if (orgPdf.status !== 200) return;
    expect(sha256Hex(orgPdf.body.buffer)).toBe(beforeHash);
  });
});

describe("signature module boundaries", () => {
  it("does not import live templates", () => {
    const dir = path.join(process.cwd(), "src", "features", "signatures");
    const files = ["access.ts", "service.ts", "schema.ts", "slots.ts", "evidence.ts", "actions.ts"];
    for (const file of files) {
      const source = readFileSync(path.join(dir, file), "utf8");
      expect(source, file).not.toMatch("features/templates");
    }
  });
});
