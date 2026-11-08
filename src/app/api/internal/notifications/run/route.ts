import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { processPendingJobs } from "@/features/notifications/process";
import { enqueueDueNotificationJobs } from "@/features/notifications/scan";
import { db } from "@/lib/db";

export const maxDuration = 60;

function authorized(request: Request) {
  const header = request.headers.get("authorization") ?? "";
  const candidates = [
    process.env.NOTIFICATIONS_CRON_SECRET?.trim(),
    process.env.CRON_SECRET?.trim(),
  ].filter((value): value is string => Boolean(value));

  for (const secret of candidates) {
    const expected = `Bearer ${secret}`;
    const left = Buffer.from(header);
    const right = Buffer.from(expected);
    if (left.length === right.length && timingSafeEqual(left, right)) {
      return true;
    }
  }
  return false;
}

export async function POST(request: Request) {
  if (!authorized(request)) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  await enqueueDueNotificationJobs(db);
  const result = await processPendingJobs(db);
  return NextResponse.json({ ok: true, processed: result.processed });
}

/** Vercel Cron invokes GET; keep POST for manual/ops triggers. */
export async function GET(request: Request) {
  return POST(request);
}

