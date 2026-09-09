import { NextResponse } from "next/server";
import { handleListNotifications, handleMarkNotificationsRead } from "@/features/notifications/access";
import { db } from "@/lib/db";
import { apiIdentityFromAuth } from "@/server/api-identity";

export async function GET() {
  const result = await handleListNotifications(db, await apiIdentityFromAuth());
  return NextResponse.json(result.body, { status: result.status });
}

export async function PATCH(request: Request) {
  let raw: { ids?: unknown; all?: unknown; organizationId?: unknown } = {};
  try {
    raw = (await request.json()) as typeof raw;
  } catch {
    raw = {};
  }
  const result = await handleMarkNotificationsRead(db, await apiIdentityFromAuth(), raw);
  return NextResponse.json(result.body, { status: result.status });
}
