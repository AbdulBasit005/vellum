import { describe, expect, it } from "vitest";
import { computeMrr, monthlyMrrForSubscription, type SubscriptionForMrr } from "@/features/admin/revenue/mrr";

function sub(partial: Partial<SubscriptionForMrr> & Pick<SubscriptionForMrr, "id" | "planKey">): SubscriptionForMrr {
  return {
    status: "ACTIVE",
    interval: "MONTHLY",
    amountMinor: 2900,
    currency: "USD",
    ...partial,
  };
}

describe("MRR / ARR", () => {
  it("normalizes quarterly and yearly to monthly", () => {
    expect(monthlyMrrForSubscription(sub({ id: "1", planKey: "pro", interval: "QUARTERLY", amountMinor: 8700 }))).toBe(
      2900,
    );
    expect(monthlyMrrForSubscription(sub({ id: "2", planKey: "pro", interval: "YEARLY", amountMinor: 34800 }))).toBe(
      2900,
    );
  });

  it("excludes TRIALING, PAUSED, CANCELED; includes PAST_DUE", () => {
    const result = computeMrr([
      sub({ id: "a", planKey: "pro", status: "ACTIVE", amountMinor: 1000 }),
      sub({ id: "b", planKey: "pro", status: "PAST_DUE", amountMinor: 1000 }),
      sub({ id: "c", planKey: "pro", status: "TRIALING", amountMinor: 1000 }),
      sub({ id: "d", planKey: "pro", status: "PAUSED", amountMinor: 1000 }),
      sub({ id: "e", planKey: "pro", status: "CANCELED", amountMinor: 1000 }),
    ]);
    expect(result.totalsByCurrency[0]?.mrrMinor).toBe(2000);
    expect(result.trialCount).toBe(1);
  });

  it("applies percent discount only while active; ONCE expired does not reduce MRR", () => {
    const now = new Date("2026-06-01T00:00:00Z");
    const active = monthlyMrrForSubscription(
      sub({
        id: "1",
        planKey: "pro",
        amountMinor: 1000,
        discountType: "PERCENT",
        discountValue: 10,
        discountDuration: "FOREVER",
      }),
      now,
    );
    expect(active).toBe(900);

    const expiredOnce = monthlyMrrForSubscription(
      sub({
        id: "2",
        planKey: "pro",
        amountMinor: 1000,
        discountType: "PERCENT",
        discountValue: 50,
        discountDuration: "ONCE",
        discountEndsAt: new Date("2026-05-01T00:00:00Z"),
      }),
      now,
    );
    expect(expiredOnce).toBe(1000);
  });

  it("applies fixed discount in matching currency", () => {
    const mrr = monthlyMrrForSubscription(
      sub({
        id: "1",
        planKey: "pro",
        amountMinor: 2900,
        discountType: "FIXED",
        discountValue: 400,
        discountCurrency: "USD",
        discountDuration: "FOREVER",
      }),
    );
    expect(mrr).toBe(2500);
  });

  it("rounds half-up per plan/currency; breakdown equals total; ARR = unrounded*12 rounded once", () => {
    // 1000/3 + 1000/3 = 666.666... → two rows round to 333+333=666; exact ARR from sum
    const result = computeMrr([
      sub({ id: "1", planKey: "pro", interval: "QUARTERLY", amountMinor: 1000 }),
      sub({ id: "2", planKey: "business", interval: "QUARTERLY", amountMinor: 1000 }),
    ]);
    const total = result.totalsByCurrency[0]!;
    const breakdownSum = result.byPlanCurrency.reduce((s, r) => s + r.mrrMinor, 0);
    expect(breakdownSum).toBe(total.mrrMinor);
    expect(total.arrMinor).toBe(Math.round((1000 / 3 + 1000 / 3) * 12));
  });

  it("reports multi-currency without FX conversion", () => {
    const result = computeMrr([
      sub({ id: "1", planKey: "pro", currency: "USD", amountMinor: 1000 }),
      sub({ id: "2", planKey: "pro", currency: "EUR", amountMinor: 2000 }),
    ]);
    expect(result.multiCurrency).toBe(true);
    expect(result.totalsByCurrency).toHaveLength(2);
  });
});
