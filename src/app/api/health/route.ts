import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { log } from "@/server/log";
import { emailConfigHealth } from "@/server/production-config";

export const dynamic = "force-dynamic";

/**
 * Liveness/readiness probe. Does not expose secrets, URLs, or infra details.
 */
export async function GET() {
  const checks: {
    database: "up" | "down";
    redis: "up" | "down" | "skipped";
    email: "ok" | "misconfigured" | "skipped";
  } = {
    database: "down",
    redis: "skipped",
    email: emailConfigHealth(),
  };

  try {
    await db.$queryRaw`SELECT 1`;
    checks.database = "up";
  } catch (error) {
    log.error("health check database failed", {
      message: error instanceof Error ? error.message.slice(0, 120) : "unknown",
    });
  }

  const redisUrl = process.env.REDIS_URL?.trim();
  if (redisUrl) {
    try {
      const { createClient } = await import("redis");
      const client = createClient({ url: redisUrl });
      client.on("error", () => {});
      await client.connect();
      await client.ping();
      await client.quit();
      checks.redis = "up";
    } catch {
      checks.redis = "down";
    }
  }

  const ok =
    checks.database === "up" && checks.redis !== "down" && checks.email !== "misconfigured";
  return NextResponse.json(
    {
      ok,
      status: ok ? "healthy" : "degraded",
      checks,
    },
    { status: ok ? 200 : 503 },
  );
}
