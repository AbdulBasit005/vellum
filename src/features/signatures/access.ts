import type { PrismaClient } from "@prisma/client";
import type { AccessSession, JsonResponse } from "@/features/contracts/access";
import { getContractForOrg } from "@/features/contracts/service";
import { signedPdfDownloadName } from "@/features/documents/filename";
import { PORTAL_INVALID } from "@/features/portal/service";
import { parseEvidenceJson } from "@/features/signatures/evidence";
import { signInputSchema, type SignInput } from "@/features/signatures/schema";
import {
  completeSignature,
  getLatestSignedDocumentForOrg,
  type SignMetadata,
} from "@/features/signatures/service";
import { writeAuditLog } from "@/server/audit";
import { authorizeApiRequest } from "@/server/api-auth";
import { ConflictError, NotFoundError } from "@/server/errors";

const NOT_FOUND = "Contract not found.";

function publicError(message: string) {
  return { error: message };
}

function mapWriteError(error: unknown): JsonResponse<{ error: string }> {
  if (error instanceof NotFoundError) {
    return { status: 404, body: publicError(error.message) };
  }
  if (error instanceof ConflictError) {
    return { status: 409, body: publicError(error.message) };
  }
  return { status: 400, body: publicError("Unable to complete the signature right now. Please try again.") };
}

export function toPublicEvidence(raw: string) {
  const evidence = parseEvidenceJson(raw);
  return {
    signingRequestId: evidence.signingRequestId,
    contractId: evidence.contractId,
    issuedVersion: evidence.issuedVersion,
    signerName: evidence.signerName,
    signerEmail: evidence.signerEmail,
    typedName: evidence.typedName,
    method: evidence.method,
    consentText: evidence.consentText,
    consentedAt: evidence.consentedAt,
    signedAt: evidence.signedAt,
    sourceDocumentSha256: evidence.sourceDocumentSha256,
    signedDocumentSha256: evidence.signedDocumentSha256,
    signatureRoles: evidence.signatureRoles,
  };
}

export async function handleCompleteSignature(
  db: PrismaClient,
  token: string,
  raw: SignInput | Record<string, unknown>,
  meta: SignMetadata,
) {
  const parsed = signInputSchema.safeParse(raw);
  if (!parsed.success) {
    return {
      status: 400 as const,
      body: { error: parsed.error.issues[0]?.message ?? "Check the signature details and try again." },
    };
  }

  try {
    const access = await completeSignature(db, token, parsed.data, meta);
    if (access.kind !== "review") {
      return { status: 409 as const, body: { error: PORTAL_INVALID } };
    }
    return { status: 200 as const, body: { state: "review" as const, review: access.review } };
  } catch (error) {
    return mapWriteError(error);
  }
}

export async function handleGetSignedContractPdf(
  db: PrismaClient,
  session: AccessSession | null,
  contractId: string,
  query: { download?: boolean },
) {
  const authz = await authorizeApiRequest(db, session, "contracts:read");
  if (!authz.ok) return authz.response;

  const signed = await getLatestSignedDocumentForOrg(db, {
    organizationId: authz.organizationId,
    contractId,
  });
  const contract = await getContractForOrg(db, {
    organizationId: authz.organizationId,
    contractId,
  });
  if (!signed || !contract) {
    return { status: 404, body: publicError(NOT_FOUND) };
  }

  if (query.download) {
    await writeAuditLog({
      organizationId: authz.organizationId,
      actorUserId: authz.userId,
      action: "contract.signed_pdf_downloaded",
      entityType: "contract",
      entityId: contractId,
      metadata: { issuedVersion: signed.issuedVersion, signedDocumentSha256: signed.signedDocumentSha256 },
    }, db);
  }

  const evidence = toPublicEvidence(signed.evidenceJson);
  return {
    status: 200 as const,
    body: {
      buffer: Buffer.from(signed.pdfBytes),
      filename: signedPdfDownloadName(contract.title, signed.issuedVersion),
      contentType: "application/pdf" as const,
      evidence,
    },
  };
}
