import type { PrismaClient } from "@prisma/client";
import { hasPermission, type Permission, type Role } from "@/lib/permissions";
import { findActiveMembership } from "@/server/membership";

export const API_UNAUTHENTICATED = "Sign in to continue.";
export const API_FORBIDDEN = "You do not have permission to do that.";

/**
 * Identity extracted from the authenticated session. `organizationId` is a
 * JWT workspace hint only. `role` is accepted so stale tokens can be passed
 * through in tests; it is never used for authorization.
 */
export type ApiAuthIdentity = {
  userId: string;
  userName?: string | null;
  userEmail?: string | null;
  organizationId?: string | null;
  organizationName?: string | null;
  role?: string | null;
};

export type LiveApiSession = {
  userId: string;
  userName: string;
  userEmail: string | null;
  organizationId: string;
  organizationName: string;
  role: Role;
};

export type ApiAuthFailure = {
  status: 401 | 403;
  body: { error: string };
};

export type ApiAuthResult = ({ ok: true } & LiveApiSession) | { ok: false; response: ApiAuthFailure };

function publicError(message: string) {
  return { error: message };
}

export async function resolveLiveApiSession(
  db: PrismaClient,
  identity: ApiAuthIdentity | null,
): Promise<ApiAuthResult> {
  if (!identity?.userId) {
    return { ok: false, response: { status: 401, body: publicError(API_UNAUTHENTICATED) } };
  }

  const membership = await findActiveMembership(db, identity.userId, identity.organizationId);
  if (!membership) {
    return { ok: false, response: { status: 403, body: publicError(API_FORBIDDEN) } };
  }

  return {
    ok: true,
    userId: membership.userId,
    userName: membership.userName,
    userEmail: membership.userEmail,
    organizationId: membership.organizationId,
    organizationName: membership.organizationName,
    role: membership.role,
  };
}

export async function authorizeApiRequest(
  db: PrismaClient,
  identity: ApiAuthIdentity | null,
  permission: Permission,
): Promise<ApiAuthResult> {
  const resolved = await resolveLiveApiSession(db, identity);
  if (!resolved.ok) return resolved;
  if (!hasPermission(resolved.role, permission)) {
    return { ok: false, response: { status: 403, body: publicError(API_FORBIDDEN) } };
  }
  return resolved;
}
