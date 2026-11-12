import { RATE_LIMIT_POLICIES, getRateLimitStore, rateLimitKey } from "@/server/rate-limit";
import type { RateLimitDecision } from "@/server/rate-limit/service";
import type { RateLimitStore } from "@/server/rate-limit/store";

/** Admin auth limits — tighter than customer sign-in. */
export const ADMIN_RATE_LIMIT_POLICIES = {
  adminSignInIp: {
    limit: 20,
    windowMs: 15 * 60 * 1000,
  },
  adminSignInIdentity: {
    limit: 8,
    windowMs: 15 * 60 * 1000,
  },
  adminMfaIp: {
    limit: 30,
    windowMs: 15 * 60 * 1000,
  },
} as const;

/**
 * Fail-closed hit. Unlike customer `hitRateLimit`, store errors deny the request.
 */
export async function hitAdminRateLimit(
  store: RateLimitStore,
  key: string,
  limit: number,
  windowMs: number,
  now = Date.now(),
): Promise<RateLimitDecision> {
  try {
    const current = await store.hit(key, windowMs);
    return {
      allowed: current.count <= limit,
      count: current.count,
      resetAt: current.resetAt,
      retryAfterSeconds: Math.max(1, Math.ceil((current.resetAt - now) / 1000)),
    };
  } catch {
    return {
      allowed: false,
      count: limit + 1,
      resetAt: now + windowMs,
      retryAfterSeconds: Math.max(1, Math.ceil(windowMs / 1000)),
    };
  }
}

export async function consumeAdminSignInAttempt(input: {
  ip: string;
  email: string;
}): Promise<{ allowed: boolean; retryAfterSeconds: number }> {
  void RATE_LIMIT_POLICIES; // keep import stable for shared keys helper
  const store = getRateLimitStore();
  const ipHit = await hitAdminRateLimit(
    store,
    rateLimitKey("admin-signin", "ip", input.ip),
    ADMIN_RATE_LIMIT_POLICIES.adminSignInIp.limit,
    ADMIN_RATE_LIMIT_POLICIES.adminSignInIp.windowMs,
  );
  if (!ipHit.allowed) {
    return { allowed: false, retryAfterSeconds: ipHit.retryAfterSeconds };
  }
  const idHit = await hitAdminRateLimit(
    store,
    rateLimitKey("admin-signin", "id", input.email.trim().toLowerCase()),
    ADMIN_RATE_LIMIT_POLICIES.adminSignInIdentity.limit,
    ADMIN_RATE_LIMIT_POLICIES.adminSignInIdentity.windowMs,
  );
  return { allowed: idHit.allowed, retryAfterSeconds: idHit.retryAfterSeconds };
}

export async function consumeAdminMfaAttempt(input: {
  ip: string;
}): Promise<{ allowed: boolean; retryAfterSeconds: number }> {
  const store = getRateLimitStore();
  const hit = await hitAdminRateLimit(
    store,
    rateLimitKey("admin-mfa", "ip", input.ip),
    ADMIN_RATE_LIMIT_POLICIES.adminMfaIp.limit,
    ADMIN_RATE_LIMIT_POLICIES.adminMfaIp.windowMs,
  );
  return { allowed: hit.allowed, retryAfterSeconds: hit.retryAfterSeconds };
}
