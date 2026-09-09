import { NextResponse } from "next/server";
import { checkSignInRateLimit, consumePortalIpAttempt, type RateLimitGuard } from "@/server/rate-limit/guards";
import { RATE_LIMIT_MESSAGES } from "@/server/rate-limit/policies";

export function isCredentialsCallback(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.pathname.endsWith("/callback/credentials");
  } catch {
    return url.includes("/callback/credentials");
  }
}

async function emailFromAuthRequest(request: Request): Promise<string | null> {
  try {
    const clone = request.clone();
    const contentType = clone.headers.get("content-type") ?? "";
    if (contentType.includes("application/json")) {
      const body = (await clone.json()) as { email?: unknown };
      return typeof body.email === "string" ? body.email : null;
    }
    const form = await clone.formData();
    const email = form.get("email");
    return typeof email === "string" ? email : null;
  } catch {
    return null;
  }
}

export async function inspectCredentialsRequest(request: Request): Promise<RateLimitGuard> {
  const email = await emailFromAuthRequest(request);
  if (!email) return { ok: true };
  return checkSignInRateLimit({ email, headers: request.headers });
}

export function rateLimitedJson(guard: Extract<RateLimitGuard, { ok: false }>) {
  return NextResponse.json(
    { error: guard.message },
    {
      status: 429,
      headers: {
        "Retry-After": String(guard.retryAfterSeconds),
        "Cache-Control": "private, no-store",
      },
    },
  );
}

export async function enforcePortalHttpRateLimit(headers: Headers): Promise<NextResponse | null> {
  const guard = await consumePortalIpAttempt(headers);
  if (guard.ok) return null;
  return rateLimitedJson(guard);
}

export { RATE_LIMIT_MESSAGES };
