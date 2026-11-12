import { afterEach, describe, expect, it } from "vitest";
import {
  ADMIN_RATE_LIMIT_POLICIES,
  consumeAdminSignInAttempt,
  hitAdminRateLimit,
} from "@/server/admin/rate-limit";
import { MemoryRateLimitStore, setRateLimitStoreForTests } from "@/server/rate-limit/store";

afterEach(() => {
  setRateLimitStoreForTests(null);
});

describe("admin rate limits", () => {
  it("fails closed when the store throws", async () => {
    const store = {
      async hit() {
        throw new Error("redis down");
      },
    };
    const decision = await hitAdminRateLimit(store, "admin:test", 5, 60_000);
    expect(decision.allowed).toBe(false);
  });

  it("enforces IP and identity windows", async () => {
    setRateLimitStoreForTests(new MemoryRateLimitStore());
    const email = "ops@example.com";
    for (let i = 0; i < ADMIN_RATE_LIMIT_POLICIES.adminSignInIdentity.limit; i += 1) {
      const hit = await consumeAdminSignInAttempt({ ip: "10.0.0.1", email });
      expect(hit.allowed).toBe(true);
    }
    const blocked = await consumeAdminSignInAttempt({ ip: "10.0.0.1", email });
    expect(blocked.allowed).toBe(false);
  });
});
