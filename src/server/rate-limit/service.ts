import type { RateLimitStore } from "@/server/rate-limit/store";

export type RateLimitDecision = {
  allowed: boolean;
  count: number;
  resetAt: number;
  retryAfterSeconds: number;
};

function retryAfterSeconds(resetAt: number, now: number): number {
  return Math.max(1, Math.ceil((resetAt - now) / 1000));
}

export async function peekRateLimit(
  store: RateLimitStore,
  key: string,
  limit: number,
  now = Date.now(),
): Promise<RateLimitDecision> {
  try {
    const current = await store.peek(key);
    if (!current) {
      return { allowed: true, count: 0, resetAt: now, retryAfterSeconds: 1 };
    }
    return {
      allowed: current.count < limit,
      count: current.count,
      resetAt: current.resetAt,
      retryAfterSeconds: retryAfterSeconds(current.resetAt, now),
    };
  } catch {
    return { allowed: true, count: 0, resetAt: now, retryAfterSeconds: 1 };
  }
}

export async function hitRateLimit(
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
      retryAfterSeconds: retryAfterSeconds(current.resetAt, now),
    };
  } catch {
    return { allowed: true, count: 0, resetAt: now + windowMs, retryAfterSeconds: 1 };
  }
}

export async function resetRateLimit(store: RateLimitStore, key: string): Promise<void> {
  try {
    await store.reset(key);
  } catch {
    return;
  }
}
