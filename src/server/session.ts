import { cache } from "react";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { hasPermission, type Permission, type Role } from "@/lib/permissions";
import {
  EntitlementDeniedError,
  getOrganizationAccess,
  OrganizationRestrictedError,
  type AccessSnapshot,
  type OrgAccessStatus,
} from "@/server/billing/access";
import { recordUserGeoSeen, touchUserLastActive } from "@/server/billing/geo";
import { entitlementForPermission } from "@/server/billing/permission-map";
import { findActiveMembership } from "@/server/membership";

export class AuthorizationError extends Error {
  constructor(message = "You do not have permission to do that.") {
    super(message);
    this.name = "AuthorizationError";
  }
}

export const getSession = cache(async () => {
  return auth();
});

export const requireUser = cache(async () => {
  const session = await getSession();
  if (!session?.user?.id) {
    redirect("/sign-in");
  }

  const liveUser = await db.user.findUnique({
    where: { id: session.user.id },
    select: { id: true, accountStatus: true },
  });
  if (!liveUser || liveUser.accountStatus === "SUSPENDED" || liveUser.accountStatus === "DELETION_SCHEDULED") {
    redirect("/stale-session");
  }

  // Best-effort activity + geo (never blocks the request path on failure).
  try {
    await touchUserLastActive(db, liveUser.id);
    await recordUserGeoSeen(db, liveUser.id, await headers());
  } catch {
    // ignore
  }

  return session;
});

export type OrganizationContext = {
  userId: string;
  userName: string;
  userEmail: string;
  organizationId: string;
  organizationName: string;
  role: Role;
  accessStatus: OrgAccessStatus;
  access: AccessSnapshot;
};

export const requireOrganization = cache(async (): Promise<OrganizationContext> => {
  const session = await requireUser();
  const membership = await findActiveMembership(db, session.user.id, session.organizationId);

  if (!membership) {
    const liveUser = await db.user.findUnique({
      where: { id: session.user.id },
      select: { id: true },
    });
    if (!liveUser) {
      redirect("/stale-session");
    }
    redirect("/onboarding");
  }

  const access = await getOrganizationAccess(db, membership.organizationId);

  return {
    userId: session.user.id,
    userName: session.user.name ?? membership.userName,
    userEmail: session.user.email ?? membership.userEmail,
    organizationId: membership.organizationId,
    organizationName: membership.organizationName,
    role: membership.role,
    accessStatus: access.accessStatus,
    access,
  };
});

export async function requirePermission(permission: Permission) {
  const context = await requireOrganization();
  if (!hasPermission(context.role, permission)) {
    throw new AuthorizationError();
  }

  const entitlementKey = entitlementForPermission(permission);
  if (entitlementKey) {
    const allowed = context.access.entitlements[entitlementKey];
    const ok = typeof allowed === "boolean" ? allowed : allowed !== 0;
    if (!ok) {
      if (context.accessStatus === "RESTRICTED" || context.accessStatus === "SUSPENDED") {
        throw new OrganizationRestrictedError();
      }
      throw new EntitlementDeniedError();
    }
  }

  return context;
}

export function assertPermission(role: Role, permission: Permission) {
  if (!hasPermission(role, permission)) {
    throw new AuthorizationError();
  }
}
