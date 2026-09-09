import { NextResponse } from "next/server";
import { apiIdentityFromAuth } from "@/server/api-identity";
import { db } from "@/lib/db";
import { handleListActivity } from "@/features/activity/access";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const result = await handleListActivity(db, await apiIdentityFromAuth(), {
    from: url.searchParams.get("from") ?? undefined,
    to: url.searchParams.get("to") ?? undefined,
    actorUserId: url.searchParams.get("actorUserId") ?? undefined,
    action: url.searchParams.get("action") ?? undefined,
    entityType: url.searchParams.get("entityType") ?? undefined,
    cursor: url.searchParams.get("cursor") ?? undefined,
    organizationId: url.searchParams.get("organizationId") ?? undefined,
  });
  return NextResponse.json(result.body, { status: result.status });
}
