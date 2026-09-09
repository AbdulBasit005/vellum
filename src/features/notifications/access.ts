import type { PrismaClient } from "@prisma/client";
import { listNotificationsForUser, markNotificationsRead, toPublicNotification } from "@/features/notifications/service";
import { resolveLiveApiSession, type ApiAuthIdentity } from "@/server/api-auth";

export async function handleListNotifications(db: PrismaClient, session: ApiAuthIdentity | null) {
  const authz = await resolveLiveApiSession(db, session);
  if (!authz.ok) return authz.response;

  const items = await listNotificationsForUser(db, {
    organizationId: authz.organizationId,
    userId: authz.userId,
  });

  return {
    status: 200 as const,
    body: { items: items.map(toPublicNotification) },
  };
}

export async function handleMarkNotificationsRead(
  db: PrismaClient,
  session: ApiAuthIdentity | null,
  raw: { ids?: unknown; all?: unknown; organizationId?: unknown },
) {
  const authz = await resolveLiveApiSession(db, session);
  if (!authz.ok) return authz.response;
  void raw.organizationId;

  const ids = Array.isArray(raw.ids) ? raw.ids.filter((id): id is string => typeof id === "string") : undefined;
  const result = await markNotificationsRead(db, {
    organizationId: authz.organizationId,
    userId: authz.userId,
    ids,
    all: raw.all === true,
  });

  return { status: 200 as const, body: result };
}
