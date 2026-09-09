import { after } from "next/server";
import { db } from "@/lib/db";
import { log } from "@/server/log";

function onProcessError(error: unknown) {
  log.error("notification processing failed", {
    message: error instanceof Error ? error.message.slice(0, 120) : "unknown",
  });
}

function kickProcessing() {
  void import("@/features/notifications/process")
    .then(({ processPendingJobs }) => processPendingJobs(db))
    .catch(onProcessError);
}

/**
 * Drain the notification outbox after enqueue.
 *
 * `after()` is the serverless-friendly hook, but it often does not run after
 * Server Actions in Next.js / Turbopack. Kick processing immediately as well.
 * SKIP LOCKED makes a double run safe.
 */
export function scheduleNotificationProcessing() {
  if (process.env.VITEST) return;
  kickProcessing();
  try {
    after(kickProcessing);
  } catch {
    // `after()` is only available during a Next.js request.
  }
}
