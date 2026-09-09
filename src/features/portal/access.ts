import type { PrismaClient } from "@prisma/client";
import type { AccessSession, JsonResponse } from "@/features/contracts/access";
import { pdfDownloadName, signedPdfDownloadName } from "@/features/documents/filename";
import { renderContractPdf } from "@/features/documents/pdf";
import { documentModelFromSnapshot } from "@/features/documents/snapshot";
import { inviteInputSchema } from "@/features/portal/schema";
import {
  PORTAL_INVALID,
  acceptPortalInvitation,
  createSigningRequest,
  declinePortalInvitation,
  listSigningRequestsForContract,
  resolvePortalAccess,
  revokeSigningRequest,
} from "@/features/portal/service";
import { getSignedDocumentForRequest } from "@/features/signatures/service";
import { portalPath } from "@/features/portal/token";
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
  return { status: 400, body: publicError("Unable to update the invitation right now. Please try again.") };
}

export async function handleCreateSigningRequest(
  db: PrismaClient,
  session: AccessSession | null,
  contractId: string,
  raw: Record<string, unknown>,
) {
  const authz = await authorizeApiRequest(db, session, "contracts:send");
  if (!authz.ok) return authz.response;

  const parsed = inviteInputSchema.safeParse(raw);
  if (!parsed.success) {
    return { status: 400, body: publicError("Check the invitation details and try again.") };
  }

  try {
    const created = await createSigningRequest(db, {
      organizationId: authz.organizationId,
      actorUserId: authz.userId,
      contractId,
      data: parsed.data,
    });
    return {
      status: 201,
      body: {
        invitation: created.request,
        portalPath: portalPath(created.token),
      },
    };
  } catch (error) {
    return mapWriteError(error);
  }
}

export async function handleListSigningRequests(
  db: PrismaClient,
  session: AccessSession | null,
  contractId: string,
) {
  const authz = await authorizeApiRequest(db, session, "contracts:read");
  if (!authz.ok) return authz.response;

  const items = await listSigningRequestsForContract(db, {
    organizationId: authz.organizationId,
    contractId,
  });
  if (!items) {
    return { status: 404, body: publicError(NOT_FOUND) };
  }
  return { status: 200, body: { items } };
}

export async function handleRevokeSigningRequest(
  db: PrismaClient,
  session: AccessSession | null,
  contractId: string,
  requestId: string,
) {
  const authz = await authorizeApiRequest(db, session, "contracts:send");
  if (!authz.ok) return authz.response;

  try {
    const invitation = await revokeSigningRequest(db, {
      organizationId: authz.organizationId,
      actorUserId: authz.userId,
      contractId,
      requestId,
    });
    return { status: 200, body: { invitation } };
  } catch (error) {
    return mapWriteError(error);
  }
}

export async function handleResolvePortal(db: PrismaClient, token: string) {
  const access = await resolvePortalAccess(db, token);
  if (access.kind === "invalid") {
    return { status: 404 as const, body: { error: PORTAL_INVALID } };
  }
  if (access.kind === "declined") {
    return {
      status: 200 as const,
      body: { state: "declined" as const, organizationName: access.organizationName },
    };
  }
  return { status: 200 as const, body: { state: "review" as const, review: access.review } };
}

export async function handleAcceptPortal(db: PrismaClient, token: string) {
  try {
    const access = await acceptPortalInvitation(db, token);
    if (access.kind !== "review") {
      return { status: 409 as const, body: { error: PORTAL_INVALID } };
    }
    return { status: 200 as const, body: { state: "review" as const, review: access.review } };
  } catch (error) {
    return mapWriteError(error);
  }
}

export async function handleDeclinePortal(db: PrismaClient, token: string) {
  try {
    const access = await declinePortalInvitation(db, token);
    if (access.kind !== "declined") {
      return { status: 409 as const, body: { error: PORTAL_INVALID } };
    }
    return {
      status: 200 as const,
      body: { state: "declined" as const, organizationName: access.organizationName },
    };
  } catch (error) {
    return mapWriteError(error);
  }
}

export async function handleGetPortalPdf(
  db: PrismaClient,
  token: string,
  query: { download?: boolean },
) {
  const access = await resolvePortalAccess(db, token);
  if (access.kind !== "review") {
    return { status: 404 as const, body: { error: PORTAL_INVALID } };
  }

  const signed =
    access.review.invitationStatus === "COMPLETED"
      ? await getSignedDocumentForRequest(db, access.requestId)
      : null;
  const buffer = signed
    ? Buffer.from(signed.pdfBytes)
    : await renderContractPdf(documentModelFromSnapshot(access.snapshot));
  const filename = signed
    ? signedPdfDownloadName(access.snapshot.title, access.snapshot.version)
    : pdfDownloadName(access.snapshot.title, access.snapshot.version);
  if (query.download) {
    await writeAuditLog(
      {
        organizationId: access.organizationId,
        action: "signing_request.pdf_downloaded",
        entityType: "contract",
        entityId: access.contractId,
        metadata: { requestId: access.requestId, issuedVersion: access.snapshot.version },
      },
      db,
    );
  }

  return {
    status: 200 as const,
    body: {
      buffer,
      filename,
      contentType: "application/pdf" as const,
    },
  };
}

export function responseLeaksPortal(body: unknown, secret: string) {
  if (body instanceof Buffer) {
    return body.toString("latin1").includes(secret) || body.toString("utf8").includes(secret);
  }
  return JSON.stringify(body).includes(secret);
}
