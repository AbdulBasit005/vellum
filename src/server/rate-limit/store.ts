import { RedisRateLimitStore } from "@/server/rate-limit/redis-store";

/**
 * Counter store for rate limiting.
 *
 * MemoryRateLimitStore is process-local (dev/tests/single instance).
 * When REDIS_URL is set, getRateLimitStore() returns RedisRateLimitStore.
 * Route guards stay store-agnostic. service.ts fails open if the store errors.
 */
export type RateLimitCounter = {
  count: number;
  resetAt: number;
};

export type RateLimitStore = {
  hit(key: string, windowMs: number): Promise<RateLimitCounter>;
  peek(key: string): Promise<RateLimitCounter | null>;
  reset(key: string): Promise<void>;
};

export type RateLimitClock = () => number;

export class MemoryRateLimitStore implements RateLimitStore {
  private readonly buckets = new Map<string, RateLimitCounter>();

  constructor(private readonly now: RateLimitClock = Date.now) {}

  async hit(key: string, windowMs: number): Promise<RateLimitCounter> {
    const current = this.live(key);
    if (!current) {
      const created = { count: 1, resetAt: this.now() + windowMs };
      this.buckets.set(key, created);
      return created;
    }
    current.count += 1;
    return current;
  }

  async peek(key: string): Promise<RateLimitCounter | null> {
    return this.live(key);
  }

  async reset(key: string): Promise<void> {
    this.buckets.delete(key);
  }

  /** Test helper. Never log these in production. */
  inspectKeys(): string[] {
    return [...this.buckets.keys()];
  }

  private live(key: string): RateLimitCounter | null {
    const existing = this.buckets.get(key);
    if (!existing) return null;
    if (existing.resetAt <= this.now()) {
      this.buckets.delete(key);
      return null;
    }
    return existing;
  }
}

const processStore = new MemoryRateLimitStore();

let testOverride: RateLimitStore | null = null;
let resolvedStore: RateLimitStore | null = null;

function resolveDefaultStore(): RateLimitStore {
  const redisUrl = process.env.REDIS_URL?.trim();
  if (!redisUrl) return processStore;
  return new RedisRateLimitStore(redisUrl);
}

export function getRateLimitStore(): RateLimitStore {
  if (testOverride) return testOverride;
  if (!resolvedStore) resolvedStore = resolveDefaultStore();
  return resolvedStore;
}

/** Tests only. */
export function setRateLimitStoreForTests(store: RateLimitStore | null) {
  testOverride = store;
  if (store === null) {
    resolvedStore = null;
  }
}
