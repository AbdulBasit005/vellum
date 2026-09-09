import type { NextRequest } from "next/server";
import { handlers } from "@/lib/auth";
import { inspectCredentialsRequest, isCredentialsCallback, rateLimitedJson } from "@/server/rate-limit";

export const { GET } = handlers;

export async function POST(request: NextRequest) {
  if (isCredentialsCallback(request.url)) {
    const guard = await inspectCredentialsRequest(request);
    if (!guard.ok) {
      return rateLimitedJson(guard);
    }
  }

  return handlers.POST(request);
}
