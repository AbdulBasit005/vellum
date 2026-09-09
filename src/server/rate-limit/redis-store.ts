import { createClient, type RedisClientType } from "redis";
import type { RateLimitCounter, RateLimitStore } from "@/server/rate-limit/store";
import { log } from "@/server/log";

/**
 * Shared Redis counter store. Same hit/peek/reset semantics as MemoryRateLimitStore.
 * Failures propagate so callers (rate-limit/service) can fail open.
 */
export class RedisRateLimitStore implements RateLimitStore {
  private client: RedisClientType | null = null;
  private connectPromise: Promise<RedisClientType> | null = null;

  constructor(private readonly url: string) {}

  async hit(key: string, windowMs: number): Promise<RateLimitCounter> {
    const client = await this.connection();
    const count = await client.incr(key);
    if (count === 1) {
      await client.pExpire(key, windowMs);
    }
    let ttl = await client.pTTL(key);
    if (ttl < 0) {
      await client.pExpire(key, windowMs);
      ttl = windowMs;
    }
    return { count, resetAt: Date.now() + ttl };
  }

  async peek(key: string): Promise<RateLimitCounter | null> {
    const client = await this.connection();
    const raw = await client.get(key);
    if (raw == null) return null;
    const count = Number.parseInt(raw, 10);
    if (!Number.isFinite(count)) return null;
    const ttl = await client.pTTL(key);
    if (ttl < 0) return null;
    return { count, resetAt: Date.now() + ttl };
  }

  async reset(key: string): Promise<void> {
    const client = await this.connection();
    await client.del(key);
  }

  private async connection(): Promise<RedisClientType> {
    if (this.client?.isOpen) return this.client;
    if (!this.connectPromise) {
      this.connectPromise = (async () => {
        const client = createClient({ url: this.url });
        client.on("error", (error) => {
          log.warn("redis rate-limit client error", {
            message: error instanceof Error ? error.message : "unknown",
          });
        });
        await client.connect();
        this.client = client as RedisClientType;
        return this.client;
      })().catch((error) => {
        this.connectPromise = null;
        throw error;
      });
    }
    return this.connectPromise;
  }
}
