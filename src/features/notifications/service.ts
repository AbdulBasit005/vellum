import type { PrismaClient } from "@prisma/client";
import { forOrganization } from "@/server/tenant";

export async function listNotificationsForUser(
  db: PrismaClient,
  input: { organizationId: string; userId: string; take?: number },
) {
  return db.notification.findMany({
    where: {
      ...forOrganization(input.organizationId),
      userId: input.userId,
    },
    orderBy: { createdAt: "desc" },
    take: input.take ?? 50,
  });
}

export async function unreadNotificationCount(
  db: PrismaClient,
  input: { organizationId: string; userId: string },
) {
  return db.notification.count({
    where: {
      ...forOrganization(input.organizationId),
      userId: input.userId,
      readAt: null,
    },
  });
}

export async function markNotificationsRead(
  db: PrismaClient,
  input: { organizationId: string; userId: string; ids?: string[]; all?: boolean },
) {
  const now = new Date();
  if (input.all) {
    const result = await db.notification.updateMany({
      where: {
        ...forOrganization(input.organizationId),
        userId: input.userId,
        readAt: null,
      },
      data: { readAt: now },
    });
    return { updated: result.count };
  }

  const ids = (input.ids ?? []).filter((id) => id.length > 0 && id.length < 64);
  if (ids.length === 0) return { updated: 0 };

  const result = await db.notification.updateMany({
    where: {
      id: { in: ids },
      ...forOrganization(input.organizationId),
      userId: input.userId,
      readAt: null,
    },
    data: { readAt: now },
  });
  return { updated: result.count };
}

export function toPublicNotification(row: {
  id: string;
  kind: string;
  title: string;
  body: string;
  href: string | null;
  createdAt: Date;
  readAt: Date | null;
}) {
  return {
    id: row.id,
    kind: row.kind,
    title: row.title,
    body: row.body,
    href: row.href,
    createdAt: row.createdAt.toISOString(),
    read: Boolean(row.readAt),
  };
}
