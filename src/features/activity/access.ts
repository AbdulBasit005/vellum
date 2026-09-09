import type { PrismaClient } from "@prisma/client";
import { listOrganizationActivity, toPublicActivity } from "@/features/activity/service";
import { authorizeApiRequest, type ApiAuthIdentity } from "@/server/api-auth";

export type AccessSession = ApiAuthIdentity;

export async function handleListActivity(
  db: PrismaClient,
  session: AccessSession | null,
  query: {
    from?: string;
    to?: string;
    actorUserId?: string;
    action?: string;
    entityType?: string;
    cursor?: string;
    organizationId?: string;
  },
) {
  const authz = await authorizeApiRequest(db, session, "audit:read");
  if (!authz.ok) return authz.response;

  const result = await listOrganizationActivity(db, {
    organizationId: authz.organizationId,
    from: query.from,
    to: query.to,
    actorUserId: query.actorUserId,
    action: query.action,
    entityType: query.entityType,
    cursor: query.cursor,
  });

  return {
    status: 200,
    body: {
      items: result.items.map(toPublicActivity),
      nextCursor: result.nextCursor,
    },
  };
}
