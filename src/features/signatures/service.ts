import type { PrismaClient } from "@prisma/client";
import { renderContractPdf } from "@/features/documents/pdf";
import {
  applySignatureMarks,
  documentModelFromSnapshot,
} from "@/features/documents/snapshot";
import { evidenceAppendix, type SignatureEvidence } from "@/features/signatures/evidence";
import {
  CONSENT_TEXT,
  namesMatch,
  SIGNATURE_METHOD,
  type SignInput,
} from "@/features/signatures/schema";
import { signatureRolesForClient } from "@/features/signatures/slots";
import { loadPinnedSnapshot, PORTAL_INVALID, resolvePortalAccess } from "@/features/portal/service";
import { loadOrgBrand } from "@/features/organization/service";
import { pdfBrandFromOrg } from "@/features/organization/brand";
import { sha256Hex } from "@/lib/hash";
import { notifyContractSigned } from "@/features/notifications/events";
import { writeAuditLog } from "@/server/audit";
import { ConflictError } from "@/server/errors";
import { forOrganization } from "@/server/tenant";

type OrgScope = { organizationId: string };

const TAMPERED = "This document no longer matches the issued snapshot.";
const WRONG_NAME = "Type your name exactly as shown on this invitation.";
const NO_SLOT = "This issued snapshot has no signature placeholder for you.";
const ALREADY_SIGNED = "This invitation has already been signed.";

export type SignMetadata = {
  ipAddress: string | null;
  userAgent: string | null;
};

export async function getSignedDocumentForRequest(db: PrismaClient, signingRequestId: string) {
  return db.signedDocument.findUnique({ where: { signingRequestId } });
}

export async function getLatestSignedDocumentForOrg(
  db: PrismaClient,
  input: OrgScope & { contractId: string },
) {
  return db.signedDocument.findFirst({
    where: {
      contractId: input.contractId,
      ...forOrganization(input.organizationId),
    },
    orderBy: { createdAt: "desc" },
  });
}

export async function completeSignature(
  db: PrismaClient,
  token: string,
  input: SignInput,
  meta: SignMetadata,
) {
  const access = await resolvePortalAccess(db, token);
  if (access.kind !== "review") {
    throw new ConflictError(PORTAL_INVALID);
  }
  if (access.review.invitationStatus === "COMPLETED") {
    throw new ConflictError(ALREADY_SIGNED);
  }
  if (!access.review.canSign) {
    throw new ConflictError("Accept the agreement before signing.");
  }
  if (!input.consent) {
    throw new ConflictError("Confirm you have reviewed this issued snapshot and consent to sign.");
  }
  if (!namesMatch(input.typedName, access.review.signerName)) {
    throw new ConflictError(WRONG_NAME);
  }

  const pinned = await loadPinnedSnapshot(db, {
    organizationId: access.organizationId,
    contractId: access.contractId,
    issuedVersion: access.review.issuedVersion,
  });
  if (!pinned) {
    throw new ConflictError(PORTAL_INVALID);
  }
  if (pinned.snapshot.version !== access.review.issuedVersion) {
    throw new ConflictError(TAMPERED);
  }

  const unsignedModel = documentModelFromSnapshot(pinned.snapshot);
  const unsignedPdf = await renderContractPdf(unsignedModel);
  const sourceDocumentSha256 = sha256Hex(unsignedPdf);
  const expectedHash = access.review.sourceDocumentSha256;
  if (!expectedHash || sourceDocumentSha256 !== expectedHash) {
    throw new ConflictError(TAMPERED);
  }

  const roles = signatureRolesForClient(unsignedModel.signatures, {
    signerName: access.review.signerName,
    clientName: access.review.clientName,
  });
  if (roles.length === 0) {
    throw new ConflictError(NO_SLOT);
  }

  const signedAt = new Date();
  const consentedAt = signedAt;
  const signedAtIso = signedAt.toISOString();

  await writeAuditLog(
    {
      organizationId: access.organizationId,
      action: "signature.started",
      entityType: "contract",
      entityId: access.contractId,
      metadata: { requestId: access.requestId, issuedVersion: access.review.issuedVersion },
    },
    db,
  );
  await writeAuditLog(
    {
      organizationId: access.organizationId,
      action: "signing_request.consented",
      entityType: "contract",
      entityId: access.contractId,
      metadata: { requestId: access.requestId, issuedVersion: access.review.issuedVersion },
    },
    db,
  );

  const marks = roles.map((role) => ({
    role,
    name: input.typedName.trim().replace(/\s+/g, " "),
    signedAtLabel: signedAtIso,
  }));
  const signedModel = applySignatureMarks(unsignedModel, marks);
  const evidenceDraft: Omit<SignatureEvidence, "signedDocumentSha256"> = {
    signingRequestId: access.requestId,
    contractId: access.contractId,
    contractVersionId: pinned.version.id,
    issuedVersion: access.review.issuedVersion,
    signerName: access.review.signerName,
    signerEmail: access.review.signerEmail,
    typedName: marks[0].name,
    method: SIGNATURE_METHOD,
    consentText: CONSENT_TEXT,
    consentedAt: signedAtIso,
    signedAt: signedAtIso,
    sourceDocumentSha256,
    signatureRoles: roles,
    ipAddress: meta.ipAddress,
    userAgent: meta.userAgent,
  };

  const signedPdf = await renderContractPdf(signedModel, {
    evidence: evidenceAppendix(evidenceDraft),
    brand: pdfBrandFromOrg(await loadOrgBrand(db, access.organizationId)),
  });
  const signedDocumentSha256 = sha256Hex(signedPdf);
  const evidence: SignatureEvidence = { ...evidenceDraft, signedDocumentSha256 };
  const evidenceJson = JSON.stringify(evidence);

  try {
    await db.$transaction(async (tx) => {
      const claimed = await tx.signingRequest.updateMany({
        where: { id: access.requestId, status: "ACCEPTED" },
        data: {
          status: "COMPLETED",
          consentedAt,
          completedAt: signedAt,
        },
      });
      if (claimed.count !== 1) {
        throw new ConflictError(ALREADY_SIGNED);
      }

      const signature = await tx.signature.create({
        data: {
          organizationId: access.organizationId,
          contractId: access.contractId,
          signingRequestId: access.requestId,
          contractVersionId: pinned.version.id,
          issuedVersion: access.review.issuedVersion,
          signerName: access.review.signerName,
          signerEmail: access.review.signerEmail,
          typedName: evidence.typedName,
          method: SIGNATURE_METHOD,
          consentText: CONSENT_TEXT,
          consentedAt,
          signedAt,
          sourceDocumentSha256,
          signedDocumentSha256,
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
          status: "COMPLETED",
        },
      });

      await tx.signedDocument.create({
        data: {
          organizationId: access.organizationId,
          contractId: access.contractId,
          signingRequestId: access.requestId,
          signatureId: signature.id,
          contractVersionId: pinned.version.id,
          issuedVersion: access.review.issuedVersion,
          sourceDocumentSha256,
          signedDocumentSha256,
          evidenceJson,
          pdfBytes: Uint8Array.from(signedPdf),
        },
      });

      await tx.contract.update({
        where: { id: access.contractId },
        data: { signedAt },
      });
    });
  } catch (error) {
    if (error instanceof ConflictError) throw error;
    if (isUniqueViolation(error)) {
      throw new ConflictError(ALREADY_SIGNED);
    }
    throw error;
  }

  await writeAuditLog(
    {
      organizationId: access.organizationId,
      action: "signature.completed",
      entityType: "contract",
      entityId: access.contractId,
      metadata: {
        requestId: access.requestId,
        issuedVersion: access.review.issuedVersion,
        sourceDocumentSha256,
        signedDocumentSha256,
      },
    },
    db,
  );
  await notifyContractSigned(db, {
    organizationId: access.organizationId,
    contractId: access.contractId,
    requestId: access.requestId,
    title: access.review.title,
    version: access.review.issuedVersion,
    clientName: access.review.clientName,
    organizationName: access.review.organizationName,
    signerEmail: access.review.signerEmail,
    signerName: access.review.signerName,
  });

  return resolvePortalAccess(db, token);
}

function isUniqueViolation(error: unknown) {
  if (!error || typeof error !== "object" || !("code" in error)) return false;
  return error.code === "P2002";
}
