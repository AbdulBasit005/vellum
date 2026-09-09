import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { PrismaClient } from "@prisma/client";
import { handleCreateContract, handleIssueContract, handleReviseContract, handleUpdateContract } from "@/features/contracts/access";
import { documentModelFromSnapshot, snapshotFromVersion } from "@/features/documents/snapshot";
import { renderContractPdf } from "@/features/documents/pdf";
import {
  handleAcceptPortal,
  handleCreateSigningRequest,
  handleDeclinePortal,
  handleGetPortalPdf,
  handleListSigningRequests,
  handleResolvePortal,
  handleRevokeSigningRequest,
  responseLeaksPortal,
} from "@/features/portal/access";
import { hashPortalToken } from "@/features/portal/token";
import { createTestDb, resetDb, seedTwoOrganizations } from "@/test/client-harness";

const SECRET = "SECRET_PORTAL_ORG_B";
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

async function seedIssued() {
  const seed = await seedTwoOrganizations(db);
  const sessionA = { ...seed.sessionOwnerA, organizationName: "Northwind" };
  const sessionB = { ...seed.sessionOwnerB, organizationName: "Contoso" };

  const createdA = await handleCreateContract(db, sessionA, {
    title: "Alpha Portal MSA",
    clientId: seed.clientA.id,
    body: THIRTY,
  });
  expect(createdA.status).toBe(201);
  if (createdA.status !== 201) throw new Error("create A failed");
  const issuedA = await handleIssueContract(db, sessionA, createdA.body.contract.id);
  expect(issuedA.status).toBe(200);

  const createdB = await handleCreateContract(db, sessionB, {
    title: SECRET,
    clientId: seed.clientB.id,
    body: `${SECRET} ${FIFTEEN}`,
  });
  expect(createdB.status).toBe(201);
  if (createdB.status !== 201) throw new Error("create B failed");
  await handleIssueContract(db, sessionB, createdB.body.contract.id);

  return {
    ...seed,
    sessionA,
    sessionB,
    sessionViewerA: { ...seed.sessionViewerA, organizationName: "Northwind" },
    sessionMemberA: { ...seed.sessionMemberA, organizationName: "Northwind" },
    contractAId: createdA.body.contract.id,
    contractBId: createdB.body.contract.id,
  };
}

describe("client portal isolation", () => {
  it("does not let Organization A invite Organization B's contract", async () => {
    const seed = await seedIssued();
    const result = await handleCreateSigningRequest(db, seed.sessionA, seed.contractBId, {
      signerName: "Bravo",
      signerEmail: "bravo@contoso.test",
    });
    expect(result.status).toBe(404);
    expect(responseLeaksPortal(result.body, SECRET)).toBe(false);
    expect(responseLeaksPortal(result.body, seed.orgB.id)).toBe(false);
  });

  it("does not list Organization B invitations to Organization A", async () => {
    const seed = await seedIssued();
    await handleCreateSigningRequest(db, seed.sessionB, seed.contractBId, {
      signerName: "Bravo",
      signerEmail: "bravo@contoso.test",
    });
    const listed = await handleListSigningRequests(db, seed.sessionA, seed.contractBId);
    expect(listed.status).toBe(404);
    expect(responseLeaksPortal(listed.body, SECRET)).toBe(false);
    expect(JSON.stringify(listed.body)).not.toContain("tokenHash");
  });

  it("rejects a guessed contract id and a guessed token", async () => {
    const seed = await seedIssued();
    const missingContract = await handleCreateSigningRequest(db, seed.sessionA, "not-a-real-id", {
      signerName: "Alpha",
      signerEmail: "alpha@northwind.test",
    });
    expect(missingContract.status).toBe(404);

    const missingToken = await handleResolvePortal(db, "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa");
    expect(missingToken.status).toBe(404);
    expect(missingToken.body).toEqual({ error: "This invitation is no longer valid." });
    expect(responseLeaksPortal(missingToken.body, SECRET)).toBe(false);
    expect(responseLeaksPortal(missingToken.body, seed.orgA.id)).toBe(false);
  });

  it("does not let a viewer send invitations", async () => {
    const seed = await seedIssued();
    const result = await handleCreateSigningRequest(db, seed.sessionViewerA, seed.contractAId, {
      signerName: "Alpha",
      signerEmail: "alpha@northwind.test",
    });
    expect(result.status).toBe(403);
  });
});

describe("client portal invitation lifecycle", () => {
  it("lets a member send an invitation and the client review the pinned snapshot", async () => {
    const seed = await seedIssued();
    const created = await handleCreateSigningRequest(db, seed.sessionMemberA, seed.contractAId, {
      signerName: "Client Alpha",
      signerEmail: "alpha@northwind.test",
    });
    expect(created.status).toBe(201);
    if (created.status !== 201) return;
    expect(created.body.portalPath).toMatch(/^\/review\//);
    expect(JSON.stringify(created.body.invitation)).not.toContain("tokenHash");
    expect(JSON.stringify(created.body)).not.toContain(seed.orgA.id);

    const token = created.body.portalPath.replace("/review/", "");
    const stored = await db.signingRequest.findFirst({ where: { contractId: seed.contractAId } });
    expect(stored?.tokenHash).toBe(hashPortalToken(token));
    expect(stored?.tokenHash).not.toBe(token);
    expect(stored?.issuedVersion).toBe(1);

    const resolved = await handleResolvePortal(db, token);
    expect(resolved.status).toBe(200);
    if (resolved.status !== 200) return;
    expect(JSON.stringify(resolved.body)).not.toContain(seed.orgA.id);
    expect(JSON.stringify(resolved.body)).not.toContain("tokenHash");
    if (resolved.body.state !== "review") throw new Error("expected review");
    expect(resolved.body.review.title).toBe("Alpha Portal MSA");
    expect(resolved.body.review.issuedVersion).toBe(1);
    expect(resolved.body.review.signingAvailable).toBe(false);
    expect(resolved.body.review.canSign).toBe(false);
    expect(resolved.body.review.sourceDocumentSha256).toMatch(/^[a-f0-9]{64}$/);

    const pdf = await handleGetPortalPdf(db, token, { download: true });
    expect(pdf.status).toBe(200);
    if (pdf.status !== 200) return;
    const version = await db.contractVersion.findFirst({
      where: { contractId: seed.contractAId, version: 1 },
    });
    const fromSnapshot = await renderContractPdf(documentModelFromSnapshot(snapshotFromVersion(version!)));
    expect(pdf.body.buffer.equals(fromSnapshot)).toBe(true);
  });

  it("blocks expired, revoked, and declined invitations", async () => {
    const seed = await seedIssued();
    const created = await handleCreateSigningRequest(db, seed.sessionA, seed.contractAId, {
      signerName: "Client Alpha",
      signerEmail: "alpha@northwind.test",
    });
    expect(created.status).toBe(201);
    if (created.status !== 201) return;
    const token = created.body.portalPath.replace("/review/", "");
    const requestId = created.body.invitation.id;

    await db.signingRequest.update({
      where: { id: requestId },
      data: { expiresAt: new Date(Date.now() - 60_000) },
    });
    const expired = await handleResolvePortal(db, token);
    expect(expired.status).toBe(404);

    await db.signingRequest.update({
      where: { id: requestId },
      data: { expiresAt: new Date(Date.now() + 86_400_000), status: "SENT", revokedAt: null },
    });
    const revoked = await handleRevokeSigningRequest(db, seed.sessionA, seed.contractAId, requestId);
    expect(revoked.status).toBe(200);
    const afterRevoke = await handleResolvePortal(db, token);
    expect(afterRevoke.status).toBe(404);
    const pdf = await handleGetPortalPdf(db, token, {});
    expect(pdf.status).toBe(404);

    const second = await handleCreateSigningRequest(db, seed.sessionA, seed.contractAId, {
      signerName: "Client Alpha",
      signerEmail: "alpha@northwind.test",
    });
    expect(second.status).toBe(201);
    if (second.status !== 201) return;
    const token2 = second.body.portalPath.replace("/review/", "");
    const declined = await handleDeclinePortal(db, token2);
    expect(declined.status).toBe(200);
    const declinedView = await handleResolvePortal(db, token2);
    expect(declinedView.status).toBe(200);
    if (declinedView.status !== 200) return;
    expect(declinedView.body.state).toBe("declined");
    const declinedPdf = await handleGetPortalPdf(db, token2, {});
    expect(declinedPdf.status).toBe(404);
  });

  it("records acceptance and enables signing", async () => {
    const seed = await seedIssued();
    const created = await handleCreateSigningRequest(db, seed.sessionA, seed.contractAId, {
      signerName: "Client Alpha",
      signerEmail: "alpha@northwind.test",
    });
    expect(created.status).toBe(201);
    if (created.status !== 201) return;
    const token = created.body.portalPath.replace("/review/", "");
    const accepted = await handleAcceptPortal(db, token);
    expect(accepted.status).toBe(200);
    if (accepted.status !== 200) return;
    expect(accepted.body.state).toBe("review");
    if (accepted.body.state !== "review") return;
    expect(accepted.body.review.invitationStatus).toBe("ACCEPTED");
    expect(accepted.body.review.signingAvailable).toBe(true);
    expect(accepted.body.review.canSign).toBe(true);
    expect(accepted.body.review.canAccept).toBe(false);
  });
});

describe("client portal snapshot integrity", () => {
  it("keeps the issued snapshot after a later contract revision", async () => {
    const seed = await seedIssued();
    const created = await handleCreateSigningRequest(db, seed.sessionA, seed.contractAId, {
      signerName: "Client Alpha",
      signerEmail: "alpha@northwind.test",
    });
    expect(created.status).toBe(201);
    if (created.status !== 201) return;
    const token = created.body.portalPath.replace("/review/", "");

    const revised = await handleReviseContract(db, seed.sessionA, seed.contractAId);
    expect(revised.status).toBe(200);
    const edited = await handleUpdateContract(db, seed.sessionA, seed.contractAId, {
      title: "Alpha Portal MSA",
      clientId: seed.clientA.id,
      body: FIFTEEN,
    });
    expect(edited.status).toBe(200);

    const v1 = await db.contractVersion.findFirst({ where: { contractId: seed.contractAId, version: 1 } });
    const v2 = await db.contractVersion.findFirst({ where: { contractId: seed.contractAId, version: 2 } });
    expect(v1?.body).toContain(THIRTY);
    expect(v2?.body).toContain(FIFTEEN);

    const pdf = await handleGetPortalPdf(db, token, {});
    expect(pdf.status).toBe(200);
    if (pdf.status !== 200) return;
    const fromIssued = await renderContractPdf(documentModelFromSnapshot(snapshotFromVersion(v1!)));
    const fromDraft = await renderContractPdf(documentModelFromSnapshot(snapshotFromVersion(v2!)));
    expect(pdf.body.buffer.equals(fromIssued)).toBe(true);
    expect(pdf.body.buffer.equals(fromDraft)).toBe(false);

    const contractAfter = await db.contract.findUnique({ where: { id: seed.contractAId } });
    expect(contractAfter?.currentVersion).toBe(2);
    expect(v1?.body).toContain(THIRTY);
  });
});
