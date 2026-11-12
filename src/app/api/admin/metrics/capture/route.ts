import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { captureDailyMetricSnapshot } from "@/features/admin/metrics/snapshot";
import { requirePlatformAdmin } from "@/server/admin/session";
import { UnauthorizedError } from "@/server/errors";

export const dynamic = "force-dynamic";

/** Authenticated admin capture, or bearer NOTIFICATIONS_CRON_SECRET for scheduled jobs. */
export async function POST(request: Request) {
  const cronSecret = process.env.NOTIFICATIONS_CRON_SECRET?.trim();
  const authHeader = request.headers.get("authorization");
  const bearer = authHeader?.startsWith("Bearer ") ? authHeader.slice(7).trim() : null;

  try {
    if (cronSecret && bearer && bearer === cronSecret) {
      const rows = await captureDailyMetricSnapshot(db);
      return NextResponse.json({ ok: true, count: rows.length });
    }

    await requirePlatformAdmin(db);
    const rows = await captureDailyMetricSnapshot(db);
    return NextResponse.json({ ok: true, count: rows.length });
  } catch (error) {
    if (error instanceof UnauthorizedError) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    return NextResponse.json({ error: "Unable to capture metrics." }, { status: 500 });
  }
}
