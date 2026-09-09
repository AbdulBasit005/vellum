import type { PrismaClient } from "@prisma/client";
import { getContractForOrg } from "@/features/contracts/service";
import { renderContractPdf } from "@/features/documents/pdf";
import { documentModelFromSnapshot, snapshotFromVersion, type ContractVersionSnapshot } from "@/features/documents/snapshot";
import { isOpenInviteStatus, OPEN_INVITE_STATUSES, type InviteInput } from "@/features/portal/schema";
import { notifyContractDeclined, notifyContractViewed } from "@/features/notifications/events";
import { notifySigningInvitationSent } from "@/features/portal/events";
import { createPortalToken, hashPortalToken, portalPath } from "@/features/portal/token";
import { sha256Hex } from "@/lib/hash";
import { writeAuditLog } from "@/server/audit";
import { ConflictError, NotFoundError } from "@/server/errors";
import { forOrganization } from "@/server/tenant";

type OrgScope = { organizationId: string };

export const PORTAL_INVALID = "This invitation is no longer valid.";

export type PublicInvitationStatus = "SENT" | "VIEWED" | "ACCEPTED" | "COMPLETED";

export type PublicPortalReview = {
  title: string;
  issuedVersion: number;
  organizationName: string;
  clientName: string;
  clientCompany: string | null;
  description: string | null;
  valueCents: number | null;
  currency: string;
  startDate: Date | null;
  endDate: Date | null;
  paymentTerms: string | null;
  invitationStatus: PublicInvitationStatus;
  expiresAt: Date;
  signerName: string;
  signerEmail: string;
  sourceDocumentSha256: string | null;
  canAccept: boolean;
  canDecline: boolean;
  canSign: boolean;
  canDownload: boolean;
  signingAvailable: boolean;
};

export type PortalResolution =
  | { kind: "review"; requestId: string; contractId: string; organizationId: string; snapshot: ContractVersionSnapshot; review: PublicPortalReview }
  | { kind: "declined"; organizationId: string; organizationName: string }
  | { kind: "invalid" };

function isExpired(expiresAt: Date, now: Date) {
  return expiresAt.getTime() <= now.getTime();
}

export function toOrgSigningRequest(row: {
  id: string;
  signerName: string;
  signerEmail: string;
  status: string;
  issuedVersion: number;
  sourceDocumentSha256: string | null;
  expiresAt: Date;
  viewedAt: Date | null;
  acceptedAt: Date | null;
  consentedAt: Date | null;
  declinedAt: Date | null;
  revokedAt: Date | null;
  completedAt: Date | null;
  lastViewedAt: Date | null;
  createdAt: Date;
}) {
  return {
    id: row.id,
    signerName: row.signerName,
    signerEmail: row.signerEmail,
    status: row.status,
    issuedVersion: row.issuedVersion,
    sourceDocumentSha256: row.sourceDocumentSha256,
    expiresAt: row.expiresAt,
    viewedAt: row.viewedAt,
    acceptedAt: row.acceptedAt,
    consentedAt: row.consentedAt,
    declinedAt: row.declinedAt,
    revokedAt: row.revokedAt,
    completedAt: row.completedAt,
    lastViewedAt: row.lastViewedAt,
    createdAt: row.createdAt,
  };
}

async function hashIssuedSnapshot(
  version: Parameters<typeof snapshotFromVersion>[0],
) {
  const buffer = await renderContractPdf(documentModelFromSnapshot(snapshotFromVersion(version)));
  return sha256Hex(buffer);
}

export async function createSigningRequest(
  db: PrismaClient,
  input: OrgScope & { actorUserId: string; contractId: string; data: InviteInput },
) {
  const contract = await getContractForOrg(db, {
    organizationId: input.organizationId,
    contractId: input.contractId,
  });
  if (!contract) {
    throw new NotFoundError("Contract not found.");
  }
  if (contract.status !== "ACTIVE") {
    throw new ConflictError("Only issued contracts can be sent to the client portal.");
  }

  const version = await db.contractVersion.findFirst({
    where: {
      contractId: contract.id,
      version: contract.currentVersion,
      isImmutable: true,
      ...forOrganization(input.organizationId),
    },
  });
  if (!version) {
    throw new NotFoundError("Contract not found.");
  }

  const token = createPortalToken();
  const tokenHash = hashPortalToken(token);
  const expiresAt = new Date(Date.now() + input.data.expiresInDays * 24 * 60 * 60 * 1000);
  const now = new Date();
  const sourceDocumentSha256 = await hashIssuedSnapshot(version);

  const request = await db.$transaction(async (tx) => {
    await tx.signingRequest.updateMany({
      where: {
        contractId: contract.id,
        signerEmail: input.data.signerEmail,
        status: { in: [...OPEN_INVITE_STATUSES] },
        ...forOrganization(input.organizationId),
      },
      data: { status: "REVOKED", revokedAt: now },
    });

    return tx.signingRequest.create({
      data: {
        organizationId: input.organizationId,
        contractId: contract.id,
        issuedVersion: version.version,
        tokenHash,
        signerName: input.data.signerName,
        signerEmail: input.data.signerEmail,
        status: "SENT",
        sourceDocumentSha256,
        expiresAt,
      },
    });
  });

  await writeAuditLog(
    {
      organizationId: input.organizationId,
      actorUserId: input.actorUserId,
      action: "signing_request.created",
      entityType: "contract",
      entityId: contract.id,
      metadata: {
        requestId: request.id,
        issuedVersion: version.version,
        signerEmail: input.data.signerEmail,
        sourceDocumentSha256,
      },
    },
    db,
  );
  await writeAuditLog(
    {
      organizationId: input.organizationId,
      actorUserId: input.actorUserId,
      action: "signing_request.sent",
      entityType: "contract",
      entityId: contract.id,
      metadata: { requestId: request.id, issuedVersion: version.version },
    },
    db,
  );

  const organization = await db.organization.findFirst({
    where: { id: input.organizationId },
    select: { name: true },
  });
  await notifySigningInvitationSent(db, {
    organizationId: input.organizationId,
    contractId: contract.id,
    requestId: request.id,
    title: contract.title,
    organizationName: organization?.name ?? "Your organization",
    signerName: input.data.signerName,
    signerEmail: input.data.signerEmail,
    reviewPath: portalPath(token),
  });

  return { request: toOrgSigningRequest(request), token };
}

export async function listSigningRequestsForContract(
  db: PrismaClient,
  input: OrgScope & { contractId: string },
) {
  const contract = await getContractForOrg(db, input);
  if (!contract) return null;
  const items = await db.signingRequest.findMany({
    where: {
      contractId: contract.id,
      ...forOrganization(input.organizationId),
    },
    orderBy: { createdAt: "desc" },
  });
  return items.map(toOrgSigningRequest);
}

export async function revokeSigningRequest(
  db: PrismaClient,
  input: OrgScope & { actorUserId: string; contractId: string; requestId: string },
) {
  const existing = await db.signingRequest.findFirst({
    where: {
      id: input.requestId,
      contractId: input.contractId,
      ...forOrganization(input.organizationId),
    },
  });
  if (!existing) {
    throw new NotFoundError("Invitation not found.");
  }
  if (!isOpenInviteStatus(existing.status)) {
    throw new ConflictError("Only unaccepted invitations can be revoked.");
  }

  const updated = await db.signingRequest.update({
    where: { id: existing.id },
    data: { status: "REVOKED", revokedAt: new Date() },
  });

  await writeAuditLog(
    {
      organizationId: input.organizationId,
      actorUserId: input.actorUserId,
      action: "signing_request.revoked",
      entityType: "contract",
      entityId: existing.contractId,
      metadata: { requestId: existing.id },
    },
    db,
  );

  return toOrgSigningRequest(updated);
}

async function loadPinnedSnapshot(
  db: PrismaClient,
  request: { organizationId: string; contractId: string; issuedVersion: number },
) {
  const contract = await db.contract.findFirst({
    where: {
      id: request.contractId,
      ...forOrganization(request.organizationId),
      deletedAt: null,
    },
  });
  if (!contract || contract.status === "CANCELLED") {
    return null;
  }

  const version = await db.contractVersion.findFirst({
    where: {
      contractId: contract.id,
      version: request.issuedVersion,
      ...forOrganization(request.organizationId),
    },
  });
  if (!version) return null;
  return { contract, snapshot: snapshotFromVersion(version), version };
}

function toReview(
  request: {
    signerName: string;
    signerEmail: string;
    status: string;
    expiresAt: Date;
    issuedVersion: number;
    sourceDocumentSha256: string | null;
  },
  snapshot: ContractVersionSnapshot,
): PublicPortalReview {
  const open = isOpenInviteStatus(request.status);
  const accepted = request.status === "ACCEPTED";
  const completed = request.status === "COMPLETED";
  const invitationStatus: PublicInvitationStatus = completed
    ? "COMPLETED"
    : accepted
      ? "ACCEPTED"
      : request.status === "VIEWED"
        ? "VIEWED"
        : "SENT";
  return {
    title: snapshot.title,
    issuedVersion: request.issuedVersion,
    organizationName: snapshot.organizationName,
    clientName: snapshot.clientName,
    clientCompany: snapshot.clientCompany,
    description: snapshot.description,
    valueCents: snapshot.valueCents,
    currency: snapshot.currency,
    startDate: snapshot.startDate,
    endDate: snapshot.endDate,
    paymentTerms: snapshot.paymentTerms,
    invitationStatus,
    expiresAt: request.expiresAt,
    signerName: request.signerName,
    signerEmail: request.signerEmail,
    sourceDocumentSha256: request.sourceDocumentSha256,
    canAccept: open,
    canDecline: open,
    canSign: accepted,
    canDownload: true,
    signingAvailable: accepted,
  };
}

export async function resolvePortalAccess(db: PrismaClient, token: string): Promise<PortalResolution> {
  if (!/^[A-Za-z0-9_-]{20,128}$/.test(token)) {
    return { kind: "invalid" };
  }
  const tokenHash = hashPortalToken(token);
  const request = await db.signingRequest.findFirst({ where: { tokenHash } });
  if (!request) return { kind: "invalid" };

  const now = new Date();
  if (request.status === "REVOKED") {
    return { kind: "invalid" };
  }

  if (request.status !== "COMPLETED" && isExpired(request.expiresAt, now)) {
    if (request.status !== "EXPIRED") {
      await db.signingRequest.update({
        where: { id: request.id },
        data: { status: "EXPIRED" },
      });
      await writeAuditLog(
        {
          organizationId: request.organizationId,
          action: "signing_request.expired",
          entityType: "contract",
          entityId: request.contractId,
          metadata: { requestId: request.id, issuedVersion: request.issuedVersion },
        },
        db,
      );
    }
    return { kind: "invalid" };
  }

  const pinned = await loadPinnedSnapshot(db, request);
  if (!pinned) return { kind: "invalid" };

  if (request.status === "DECLINED") {
    return {
      kind: "declined",
      organizationId: request.organizationId,
      organizationName: pinned.snapshot.organizationName,
    };
  }

  if (
    request.status !== "SENT" &&
    request.status !== "VIEWED" &&
    request.status !== "ACCEPTED" &&
    request.status !== "COMPLETED"
  ) {
    return { kind: "invalid" };
  }

  let current = request;
  if (request.status === "SENT") {
    current = await db.signingRequest.update({
      where: { id: request.id },
      data: { status: "VIEWED", viewedAt: request.viewedAt ?? now, lastViewedAt: now },
    });
    await writeAuditLog(
      {
        organizationId: request.organizationId,
        action: "signing_request.viewed",
        entityType: "contract",
        entityId: request.contractId,
        metadata: { requestId: request.id, issuedVersion: request.issuedVersion },
      },
      db,
    );
    await notifyContractViewed(db, {
      organizationId: request.organizationId,
      contractId: request.contractId,
      requestId: request.id,
      title: pinned.snapshot.title,
      version: pinned.snapshot.version,
      clientName: pinned.snapshot.clientName,
      organizationName: pinned.snapshot.organizationName,
    });
  } else {
    current = await db.signingRequest.update({
      where: { id: request.id },
      data: { lastViewedAt: now },
    });
  }

  return {
    kind: "review",
    requestId: current.id,
    contractId: current.contractId,
    organizationId: current.organizationId,
    snapshot: pinned.snapshot,
    review: toReview(current, pinned.snapshot),
  };
}

export async function acceptPortalInvitation(db: PrismaClient, token: string) {
  const access = await resolvePortalAccess(db, token);
  if (access.kind !== "review" || !access.review.canAccept) {
    throw new ConflictError(PORTAL_INVALID);
  }

  await db.signingRequest.update({
    where: { id: access.requestId },
    data: { status: "ACCEPTED", acceptedAt: new Date() },
  });

  await writeAuditLog(
    {
      organizationId: access.organizationId,
      action: "signing_request.accepted",
      entityType: "contract",
      entityId: access.contractId,
      metadata: { requestId: access.requestId, issuedVersion: access.review.issuedVersion },
    },
    db,
  );

  return resolvePortalAccess(db, token);
}

export async function declinePortalInvitation(db: PrismaClient, token: string) {
  const access = await resolvePortalAccess(db, token);
  if (access.kind !== "review" || !access.review.canDecline) {
    throw new ConflictError(PORTAL_INVALID);
  }

  await db.signingRequest.update({
    where: { id: access.requestId },
    data: { status: "DECLINED", declinedAt: new Date() },
  });

  await writeAuditLog(
    {
      organizationId: access.organizationId,
      action: "signing_request.declined",
      entityType: "contract",
      entityId: access.contractId,
      metadata: { requestId: access.requestId, issuedVersion: access.review.issuedVersion },
    },
    db,
  );
  await notifyContractDeclined(db, {
    organizationId: access.organizationId,
    contractId: access.contractId,
    requestId: access.requestId,
    title: access.review.title,
    version: access.review.issuedVersion,
    clientName: access.review.clientName,
    organizationName: access.review.organizationName,
  });

  return resolvePortalAccess(db, token);
}

export async function getPortalPdfSnapshot(db: PrismaClient, token: string) {
  const access = await resolvePortalAccess(db, token);
  if (access.kind !== "review") return null;
  return access.snapshot;
}

export { loadPinnedSnapshot };
