import { cache } from "react";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { hasPermission, type Permission, type Role } from "@/lib/permissions";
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

  return session;
});

export const requireOrganization = cache(async () => {
  const session = await requireUser();
  const membership = await findActiveMembership(db, session.user.id, session.organizationId);

  if (!membership) {
    // Membership query already joined user when a row exists. Only hit users when
    // there is no active membership — distinguish deleted account vs onboarding.
    const liveUser = await db.user.findUnique({
      where: { id: session.user.id },
      select: { id: true },
    });
    if (!liveUser) {
      redirect("/stale-session");
    }
    redirect("/onboarding");
  }

  return {
    userId: session.user.id,
    userName: session.user.name ?? membership.userName,
    userEmail: session.user.email ?? membership.userEmail,
    organizationId: membership.organizationId,
    organizationName: membership.organizationName,
    role: membership.role,
  };
});

export async function requirePermission(permission: Permission) {
  const context = await requireOrganization();
  if (!hasPermission(context.role, permission)) {
    throw new AuthorizationError();
  }
  return context;
}

export function assertPermission(role: Role, permission: Permission) {
  if (!hasPermission(role, permission)) {
    throw new AuthorizationError();
  }
}
