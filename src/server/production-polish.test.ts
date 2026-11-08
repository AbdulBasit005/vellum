import { afterEach, describe, expect, it } from "vitest";
import { GET } from "@/app/api/health/route";
import { MemoryRateLimitStore, setRateLimitStoreForTests } from "@/server/rate-limit/store";
import { RedisRateLimitStore } from "@/server/rate-limit/redis-store";
import { RATE_LIMIT_POLICIES } from "@/server/rate-limit/policies";
import { checkSignInRateLimit, recordSignInFailure } from "@/server/rate-limit/guards";
import { formatMoney } from "@/lib/format";
import { notificationCopy } from "@/features/notifications/copy";
import { appOrigin } from "@/server/app-origin";
import { emailDeliversToInbox, isDeliverableFromAddress } from "@/server/email";

afterEach(() => {
  setRateLimitStoreForTests(null);
  delete process.env.APP_ORIGIN;
});

describe("GET /api/health", () => {
  it("returns structured health without secrets", async () => {
    const response = await GET();
    const body = (await response.json()) as {
      ok: boolean;
      status: string;
      checks: { database: string; redis: string };
    };

    expect(body).toHaveProperty("ok");
    expect(body).toHaveProperty("status");
    expect(body.checks).toEqual(
      expect.objectContaining({
        database: expect.stringMatching(/^(up|down)$/),
        redis: expect.stringMatching(/^(up|down|skipped)$/),
        email: expect.stringMatching(/^(ok|misconfigured|skipped)$/),
      }),
    );

    const serialized = JSON.stringify(body);
    expect(serialized).not.toMatch(/postgres:|REDIS_URL|DATABASE_URL|password|secret/i);
    expect(serialized).not.toContain("localhost:5432");
  });
});

describe("production config helpers", () => {
  it("skips email health outside production", async () => {
    const { emailConfigHealth } = await import("@/server/production-config");
    expect(emailConfigHealth()).toBe("skipped");
  });

  it("rejects weak AUTH_SECRET in production assert", async () => {
    const previous = process.env.NODE_ENV;
    process.env.NODE_ENV = "production";
    process.env.AUTH_SECRET = "short";
    process.env.APP_ORIGIN = "https://app.example.com";
    process.env.EMAIL_PROVIDER = "resend";
    process.env.RESEND_API_KEY = "re_test";
    const { assertProductionConfig } = await import("@/server/production-config");
    expect(() => assertProductionConfig()).toThrow(/AUTH_SECRET/);
    process.env.NODE_ENV = previous;
    delete process.env.AUTH_SECRET;
    delete process.env.APP_ORIGIN;
    delete process.env.EMAIL_PROVIDER;
    delete process.env.RESEND_API_KEY;
  });
});

describe("APP_ORIGIN", () => {
  it("uses APP_ORIGIN when set", () => {
    process.env.APP_ORIGIN = "https://app.example.com/";
    expect(appOrigin()).toBe("https://app.example.com");
  });

  it("refuses silent localhost default in production", () => {
    const previous = process.env.NODE_ENV;
    process.env.NODE_ENV = "production";
    delete process.env.APP_ORIGIN;
    delete process.env.AUTH_URL;
    expect(() => appOrigin()).toThrow(/APP_ORIGIN/);
    process.env.NODE_ENV = previous;
  });
});

describe("email delivery mode", () => {
  it("treats console as development-only and resend as inbox delivery", () => {
    const previousProvider = process.env.EMAIL_PROVIDER;
    const previousKey = process.env.RESEND_API_KEY;
    process.env.EMAIL_PROVIDER = "console";
    expect(emailDeliversToInbox()).toBe(false);
    process.env.EMAIL_PROVIDER = "resend";
    process.env.RESEND_API_KEY = "re_replace_me";
    expect(emailDeliversToInbox()).toBe(false);
    process.env.RESEND_API_KEY = "re_live_abcdefghijklmnopqrstuvwxyz";
    expect(emailDeliversToInbox()).toBe(true);
    if (previousProvider == null) delete process.env.EMAIL_PROVIDER;
    else process.env.EMAIL_PROVIDER = previousProvider;
    if (previousKey == null) delete process.env.RESEND_API_KEY;
    else process.env.RESEND_API_KEY = previousKey;
  });

  it("rejects localhost and quoted-invalid From addresses", () => {
    expect(isDeliverableFromAddress("Vellum <noreply@localhost>")).toBe(false);
    expect(isDeliverableFromAddress("noreply@localhost")).toBe(false);
    expect(isDeliverableFromAddress("Vellum <noreply@nexelix.co>")).toBe(true);
    expect(isDeliverableFromAddress("noreply@nexelix.co")).toBe(true);
  });
});


describe("currency display", () => {
  it("formats money with the invoice currency, not a hardcoded USD symbol alone", () => {
    expect(formatMoney(150000, "CHF")).toMatch(/CHF|Fr/);
    expect(formatMoney(150000, "EUR")).toMatch(/€|EUR/);
    expect(formatMoney(150000, "GBP")).toMatch(/£|GBP/);
  });

  it("uses payload currency in notification copy", () => {
    const copy = notificationCopy(
      "invoice.issued",
      {
        number: "INV-1",
        totalCents: 150000,
        currency: "CHF",
        organizationName: "Acme",
      },
      "portal",
    );
    expect(copy.text).toContain("Acme");
    expect(copy.text).toMatch(/CHF|Fr/);
    expect(copy.text).not.toMatch(/\$1,500\.00/);
  });
});

describe("rate-limit Redis store", () => {
  it("preserves policy limits when using an injected Redis-compatible store", async () => {
    const store = new MemoryRateLimitStore();
    setRateLimitStoreForTests(store);
    const email = "redis-policy@example.com";
    const headers = new Headers({ "x-forwarded-for": "203.0.113.77" });

    for (let i = 0; i < RATE_LIMIT_POLICIES.signInIdentity.limit; i += 1) {
      await recordSignInFailure({ email, headers });
    }

    const blocked = await checkSignInRateLimit({ email, headers });
    expect(blocked.ok).toBe(false);
  });

  it("exercises RedisRateLimitStore when REDIS_URL is available", async () => {
    const url = process.env.REDIS_URL?.trim();
    if (!url) {
      expect(true).toBe(true);
      return;
    }

    const store = new RedisRateLimitStore(url);
    setRateLimitStoreForTests(store);
    const key = `rl:test:${Date.now()}:${Math.random().toString(16).slice(2)}`;
    const first = await store.hit(key, 5_000);
    const second = await store.hit(key, 5_000);
    expect(first.count).toBe(1);
    expect(second.count).toBe(2);
    const peeked = await store.peek(key);
    expect(peeked?.count).toBe(2);
    await store.reset(key);
    expect(await store.peek(key)).toBeNull();
  });
});
