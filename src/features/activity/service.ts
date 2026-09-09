import type { Prisma, PrismaClient } from "@prisma/client";
import {
  actionLabel,
  entityTypeLabel,
  presentActivityEvent,
  type PresentedActivity,
} from "@/features/activity/present";
import {
  ACTIVITY_PAGE_SIZE,
  decodeActivityCursor,
  encodeActivityCursor,
  isActivityAction,
  isActivityEntityType,
  parseDayEndUtc,
  parseDayStartUtc,
} from "@/features/activity/schema";
import { forOrganization } from "@/server/tenant";

export type ActivityListInput = {
  organizationId: string;
  from?: string;
  to?: string;
  actorUserId?: string;
  action?: string;
  entityType?: string;
  cursor?: string;
  /** Page size. Defaults to ACTIVITY_PAGE_SIZE. */
  take?: number;
};

export type ActivityActorOption = {
  id: string;
  name: string;
};

export async function listOrganizationActivity(db: PrismaClient, input: ActivityListInput) {
  const where: Prisma.AuditLogWhereInput = {
    ...forOrganization(input.organizationId),
  };

  const from = parseDayStartUtc(input.from);
  const to = parseDayEndUtc(input.to);
  if (from || to) {
    where.createdAt = {
      ...(from ? { gte: from } : {}),
      ...(to ? { lt: to } : {}),
    };
  }

  if (input.actorUserId) {
    where.actorUserId = input.actorUserId;
  }
  if (input.action && isActivityAction(input.action)) {
    where.action = input.action;
  }
  if (input.entityType && isActivityEntityType(input.entityType)) {
    where.entityType = input.entityType;
  }

  const cursor = decodeActivityCursor(input.cursor);
  if (cursor) {
    where.AND = [
      {
        OR: [
          { createdAt: { lt: cursor.createdAt } },
          { createdAt: cursor.createdAt, id: { lt: cursor.id } },
        ],
      },
    ];
  }

  const pageSize =
    typeof input.take === "number" && input.take > 0
      ? Math.min(Math.floor(input.take), ACTIVITY_PAGE_SIZE)
      : ACTIVITY_PAGE_SIZE;

  const rows = await db.auditLog.findMany({
    where,
    include: { actor: { select: { name: true } } },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: pageSize + 1,
  });

  const hasMore = rows.length > pageSize;
  const page = hasMore ? rows.slice(0, pageSize) : rows;
  const last = page[page.length - 1];

  return {
    items: page.map((row) => presentActivityEvent(row)),
    nextCursor: hasMore && last ? encodeActivityCursor(last) : null,
  };
}

export async function listActivityActors(
  db: PrismaClient,
  organizationId: string,
): Promise<ActivityActorOption[]> {
  const memberships = await db.membership.findMany({
    where: { organizationId, status: "ACTIVE" },
    select: {
      userId: true,
      user: { select: { name: true } },
    },
    orderBy: { user: { name: "asc" } },
  });

  const seen = new Set<string>();
  const actors: ActivityActorOption[] = [];
  for (const membership of memberships) {
    if (seen.has(membership.userId)) continue;
    seen.add(membership.userId);
    actors.push({ id: membership.userId, name: membership.user.name });
  }
  return actors;
}

export function toPublicActivity(item: PresentedActivity) {
  return {
    id: item.id,
    createdAt: item.createdAt.toISOString(),
    action: item.action,
    actionLabel: actionLabel(item.action),
    entityType: item.entityType,
    entityTypeLabel: entityTypeLabel(item.entityType),
    entityId: item.entityId,
    actorName: item.actorName,
    headline: item.headline,
    href: item.href,
    metadata: item.metadata,
  };
}
