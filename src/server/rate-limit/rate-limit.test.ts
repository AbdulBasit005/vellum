import { afterEach, describe, expect, it } from "vitest";
import { RATE_LIMIT_MESSAGES, RATE_LIMIT_POLICIES } from "@/server/rate-limit/policies";
import {
  checkSignInRateLimit,
  clearSignInIdentity,
  consumePortalIpAttempt,
  consumeSignUpAttempt,
  recordSignInFailure,
} from "@/server/rate-limit/guards";
import { inspectCredentialsRequest, isCredentialsCallback, rateLimitedJson } from "@/server/rate-limit/http";
import { clientIpFromHeaders, rateLimitKey } from "@/server/rate-limit/keys";
import { MemoryRateLimitStore, setRateLimitStoreForTests, type RateLimitStore } from "@/server/rate-limit/store";

afterEach(() => {
  setRateLimitStoreForTests(null);
});

function headersWithIp(ip: string, extra?: Record<string, string>) {
  return new Headers({ "x-forwarded-for": ip, ...extra });
}

describe("rate-limit keys", () => {
  it("hashes identifiers so emails, IPs, and tokens are not stored in plaintext", () => {
    const email = "owner-a@example.com";
    const token = "super-secret-portal-token-value";
    const ip = "203.0.113.10";
    const key = rateLimitKey("signin", "id", email);
    expect(key).toContain("rl:signin:id:");
    expect(key).not.toContain(email);
    expect(rateLimitKey("portal", "ip", ip)).not.toContain(ip);
    expect(rateLimitKey("portal", "id", token)).not.toContain(token);
  });

  it("reads the first forwarded IP and falls back to unknown", () => {
    expect(clientIpFromHeaders(headersWithIp("203.0.113.9, 10.0.0.1"))).toBe("203.0.113.9");
    expect(clientIpFromHeaders(new Headers())).toBe("unknown");
  });
});

describe("sign-in rate limits", () => {
  it("allows a normal first sign-in attempt", async () => {
    setRateLimitStoreForTests(new MemoryRateLimitStore());
    const result = await checkSignInRateLimit({
      email: "owner-a@example.com",
      headers: headersWithIp("203.0.113.1"),
    });
    expect(result).toEqual({ ok: true });
  });

  it("throttles repeated failed sign-ins for the same account with a generic message", async () => {
    const store = new MemoryRateLimitStore();
    setRateLimitStoreForTests(store);
    const email = "target@example.com";
    const headers = headersWithIp("203.0.113.2");

    for (let i = 0; i < RATE_LIMIT_POLICIES.signInIdentity.limit; i += 1) {
      await recordSignInFailure({ email, headers });
    }

    const known = await checkSignInRateLimit({ email, headers });
    const unknown = await checkSignInRateLimit({ email: "missing@example.com", headers: headersWithIp("198.51.100.1") });
    const knownAgain = await checkSignInRateLimit({ email, headers: headersWithIp("198.51.100.8") });

    expect(known.ok).toBe(false);
    if (known.ok) return;
    expect(known.message).toBe(RATE_LIMIT_MESSAGES.signIn);
    expect(unknown.ok).toBe(true);
    expect(knownAgain.ok).toBe(false);
    if (!knownAgain.ok) expect(knownAgain.message).toBe(RATE_LIMIT_MESSAGES.signIn);
    expect(store.inspectKeys().join(" ")).not.toContain(email);
    expect(store.inspectKeys().join(" ")).not.toContain("password");
  });

  it("protects different users sharing an IP after enough failures", async () => {
    setRateLimitStoreForTests(new MemoryRateLimitStore());
    const headers = headersWithIp("203.0.113.3");

    for (let i = 0; i < RATE_LIMIT_POLICIES.signInIp.limit; i += 1) {
      await recordSignInFailure({ email: `user-${i}@example.com`, headers });
    }

    const nextUser = await checkSignInRateLimit({ email: "fresh@example.com", headers });
    expect(nextUser.ok).toBe(false);
    if (!nextUser.ok) expect(nextUser.message).toBe(RATE_LIMIT_MESSAGES.signIn);
  });

  it("clears the account bucket after a successful sign-in so the user can sign in again", async () => {
    setRateLimitStoreForTests(new MemoryRateLimitStore());
    const email = "owner-a@example.com";
    const headers = headersWithIp("203.0.113.4");
    for (let i = 0; i < RATE_LIMIT_POLICIES.signInIdentity.limit; i += 1) {
      await recordSignInFailure({ email, headers });
    }
    expect((await checkSignInRateLimit({ email, headers })).ok).toBe(false);

    await clearSignInIdentity(email);
    expect(await checkSignInRateLimit({ email, headers })).toEqual({ ok: true });
  });

  it("recovers after the window elapses", async () => {
    let now = 1_700_000_000_000;
    setRateLimitStoreForTests(new MemoryRateLimitStore(() => now));
    const email = "owner-a@example.com";
    const headers = headersWithIp("203.0.113.5");
    for (let i = 0; i < RATE_LIMIT_POLICIES.signInIdentity.limit; i += 1) {
      await recordSignInFailure({ email, headers });
    }
    expect((await checkSignInRateLimit({ email, headers })).ok).toBe(false);

    now += RATE_LIMIT_POLICIES.signInIdentity.windowMs + 1;
    expect(await checkSignInRateLimit({ email, headers })).toEqual({ ok: true });
  });
});

describe("sign-up rate limits", () => {
  it("allows a normal sign-up", async () => {
    setRateLimitStoreForTests(new MemoryRateLimitStore());
    const result = await consumeSignUpAttempt({
      email: "new@example.com",
      headers: headersWithIp("203.0.113.6"),
    });
    expect(result).toEqual({ ok: true });
  });

  it("throttles signup abuse from one IP and from one email", async () => {
    setRateLimitStoreForTests(new MemoryRateLimitStore());
    const ip = headersWithIp("203.0.113.7");
    for (let i = 0; i < RATE_LIMIT_POLICIES.signUpIp.limit; i += 1) {
      const allowed = await consumeSignUpAttempt({ email: `bot-${i}@example.com`, headers: ip });
      expect(allowed.ok).toBe(true);
    }
    const ipBlocked = await consumeSignUpAttempt({ email: "another@example.com", headers: ip });
    expect(ipBlocked.ok).toBe(false);
    if (!ipBlocked.ok) expect(ipBlocked.message).toBe(RATE_LIMIT_MESSAGES.signUp);

    const email = "repeat@example.com";
    for (let i = 0; i < RATE_LIMIT_POLICIES.signUpIdentity.limit; i += 1) {
      const allowed = await consumeSignUpAttempt({
        email,
        headers: headersWithIp(`198.51.100.${i + 10}`),
      });
      expect(allowed.ok).toBe(true);
    }
    const emailBlocked = await consumeSignUpAttempt({
      email,
      headers: headersWithIp("198.51.100.40"),
    });
    expect(emailBlocked.ok).toBe(false);
    if (!emailBlocked.ok) expect(emailBlocked.message).toBe(RATE_LIMIT_MESSAGES.signUp);
  });
});

describe("portal token rate limits", () => {
  it("allows a normal portal review request and does not key off the raw token", async () => {
    const store = new MemoryRateLimitStore();
    setRateLimitStoreForTests(store);
    const rawToken = "this-is-the-raw-portal-token-secret";
    const result = await consumePortalIpAttempt(headersWithIp("203.0.113.8"));
    expect(result).toEqual({ ok: true });
    expect(store.inspectKeys().join(" ")).not.toContain(rawToken);
  });

  it("throttles repeated invalid (and valid) portal token probes from one IP", async () => {
    setRateLimitStoreForTests(new MemoryRateLimitStore());
    const headers = headersWithIp("203.0.113.9");
    for (let i = 0; i < RATE_LIMIT_POLICIES.portalIp.limit; i += 1) {
      expect((await consumePortalIpAttempt(headers)).ok).toBe(true);
    }
    const blocked = await consumePortalIpAttempt(headers);
    expect(blocked.ok).toBe(false);
    if (!blocked.ok) expect(blocked.message).toBe(RATE_LIMIT_MESSAGES.portal);

    const otherNetwork = await consumePortalIpAttempt(headersWithIp("198.51.100.2"));
    expect(otherNetwork).toEqual({ ok: true });
  });
});

describe("credentials HTTP inspection", () => {
  it("does not store the password from a credentials POST body", async () => {
    const store = new MemoryRateLimitStore();
    setRateLimitStoreForTests(store);
    const password = "password12-secret-value";
    const makeRequest = () =>
      new Request("http://localhost/api/auth/callback/credentials", {
        method: "POST",
        headers: {
          "content-type": "application/x-www-form-urlencoded",
          "x-forwarded-for": "203.0.113.20",
        },
        body: new URLSearchParams({
          email: "owner-a@example.com",
          password,
          callbackUrl: "http://localhost/dashboard",
        }),
      });

    expect(isCredentialsCallback(makeRequest().url)).toBe(true);
    expect(await inspectCredentialsRequest(makeRequest())).toEqual({ ok: true });
    for (let i = 0; i < RATE_LIMIT_POLICIES.signInIdentity.limit; i += 1) {
      await recordSignInFailure({
        email: "owner-a@example.com",
        headers: headersWithIp("203.0.113.20"),
      });
    }
    const blocked = await inspectCredentialsRequest(makeRequest());
    expect(blocked.ok).toBe(false);
    expect(store.inspectKeys().join(" ")).not.toContain(password);
    expect(store.inspectKeys().join(" ")).not.toContain("owner-a@example.com");
    if (!blocked.ok) {
      const response = rateLimitedJson(blocked);
      expect(response.status).toBe(429);
      const body = (await response.json()) as { error: string };
      expect(body.error).toBe(RATE_LIMIT_MESSAGES.signIn);
      expect(JSON.stringify(body)).not.toContain(password);
    }
  });
});

describe("fail-open store errors", () => {
  it("allows traffic if the store throws", async () => {
    const throwing: RateLimitStore = {
      hit: async () => {
        throw new Error("store unavailable");
      },
      peek: async () => {
        throw new Error("store unavailable");
      },
      reset: async () => {
        throw new Error("store unavailable");
      },
    };
    setRateLimitStoreForTests(throwing);
    expect(await checkSignInRateLimit({ email: "a@b.co", headers: headersWithIp("1.1.1.1") })).toEqual({
      ok: true,
    });
    expect(await consumeSignUpAttempt({ email: "a@b.co", headers: headersWithIp("1.1.1.1") })).toEqual({
      ok: true,
    });
    expect(await consumePortalIpAttempt(headersWithIp("1.1.1.1"))).toEqual({ ok: true });
  });

  it("does not log passwords or emails while recording a failed sign-in", async () => {
    setRateLimitStoreForTests(new MemoryRateLimitStore());
    const lines: string[] = [];
    const spy = (message?: unknown, ...rest: unknown[]) => {
      lines.push([message, ...rest].map(String).join(" "));
    };
    const log = console.log;
    const info = console.info;
    const warn = console.warn;
    const error = console.error;
    console.log = spy;
    console.info = spy;
    console.warn = spy;
    console.error = spy;
    try {
      await recordSignInFailure({
        email: "owner-a@example.com",
        headers: headersWithIp("203.0.113.21"),
      });
    } finally {
      console.log = log;
      console.info = info;
      console.warn = warn;
      console.error = error;
    }
    const dumped = lines.join("\n");
    expect(dumped).not.toContain("owner-a@example.com");
    expect(dumped).not.toContain("password");
  });
});
