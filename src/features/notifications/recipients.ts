import type { PrismaClient } from "@prisma/client";
import { hasPermission, isRole } from "@/lib/permissions";
import { permissionForKind, type NotificationKind } from "@/features/notifications/kinds";

export type MemberRecipient = {
  kind: "MEMBER";
  userId: string;
  email: string;
  name: string;
  inApp: boolean;
  emailEnabled: boolean;
};

export type PortalRecipient = {
  kind: "PORTAL";
  userId: null;
  email: string;
  name: string;
};

export type NotificationRecipient = MemberRecipient | PortalRecipient;

export async function memberRecipientsForKind(
  db: PrismaClient,
  input: { organizationId: string; kind: NotificationKind },
): Promise<MemberRecipient[]> {
  const memberships = await db.membership.findMany({
    where: { organizationId: input.organizationId, status: "ACTIVE" },
    select: {
      userId: true,
      role: true,
      user: { select: { email: true, name: true } },
    },
  });

  const permission = permissionForKind(input.kind);
  const eligible = memberships.filter(
    (membership) => isRole(membership.role) && hasPermission(membership.role, permission),
  );
  if (eligible.length === 0) return [];

  const preferences = await db.notificationPreference.findMany({
    where: {
      organizationId: input.organizationId,
      kind: input.kind,
      userId: { in: eligible.map((item) => item.userId) },
    },
  });
  const byUser = new Map(preferences.map((row) => [row.userId, row]));

  return eligible.map((membership) => {
    const preference = byUser.get(membership.userId);
    return {
      kind: "MEMBER" as const,
      userId: membership.userId,
      email: membership.user.email,
      name: membership.user.name,
      inApp: preference?.inApp ?? true,
      emailEnabled: preference?.email ?? true,
    };
  });
}
