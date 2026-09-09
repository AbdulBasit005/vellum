import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { processPendingJobs } from "@/features/notifications/process";
import { enqueueDueNotificationJobs } from "@/features/notifications/scan";
import { db } from "@/lib/db";

function authorized(request: Request) {
  const secret = process.env.NOTIFICATIONS_CRON_SECRET?.trim();
  if (!secret) return false;
  const header = request.headers.get("authorization") ?? "";
  const expected = `Bearer ${secret}`;
  const left = Buffer.from(header);
  const right = Buffer.from(expected);
  if (left.length !== right.length) return false;
  return timingSafeEqual(left, right);
}

export async function POST(request: Request) {
  if (!authorized(request)) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  await enqueueDueNotificationJobs(db);
  const result = await processPendingJobs(db);
  return NextResponse.json({ ok: true, processed: result.processed });
}
