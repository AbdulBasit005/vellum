import type { PrismaClient } from "@prisma/client";
import { isRole, type Role } from "@/lib/permissions";

export type ActiveMembership = {
  userId: string;
  userName: string;
  userEmail: string;
  organizationId: string;
  organizationName: string;
  role: Role;
};

type MembershipRow = {
  userId: string;
  organizationId: string;
  role: string;
  user: { name: string; email: string };
  organization: { name: string };
};

function toActive(membership: MembershipRow | null): ActiveMembership | null {
  if (!membership || !isRole(membership.role)) {
    return null;
  }

  return {
    userId: membership.userId,
    userName: membership.user.name,
    userEmail: membership.user.email,
    organizationId: membership.organizationId,
    organizationName: membership.organization.name,
    role: membership.role,
  };
}

/**
 * Current organization membership for a user. JWT organizationId is only a
 * workspace hint and is ignored when that membership is no longer active.
 * Role always comes from the membership row, never from a token claim.
 */
export async function findActiveMembership(
  db: PrismaClient,
  userId: string,
  preferredOrganizationId?: string | null,
): Promise<ActiveMembership | null> {
  const include = { organization: true, user: true } as const;

  if (preferredOrganizationId) {
    const preferred = await db.membership.findFirst({
      where: {
        userId,
        organizationId: preferredOrganizationId,
        status: "ACTIVE",
      },
      include,
    });
    const mapped = toActive(preferred);
    if (mapped) return mapped;
  }

  const fallback = await db.membership.findFirst({
    where: { userId, status: "ACTIVE" },
    include,
    orderBy: { createdAt: "asc" },
  });

  return toActive(fallback);
}
