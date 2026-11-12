import { describe, expect, it } from "vitest";
import { validatePromoCode, type PromoForValidation } from "@/features/admin/promos/validate";

function promo(partial: Partial<PromoForValidation> = {}): PromoForValidation {
  return {
    code: "SAVE10",
    type: "PERCENT",
    value: 10,
    currency: null,
    expiresAt: null,
    maxRedemptions: null,
    redeemedCount: 0,
    planKeysJson: null,
    discountDuration: "ONCE",
    repeatingMonths: null,
    active: true,
    deletedAt: null,
    ...partial,
  };
}

const base = { planKey: "pro", currency: "USD", listAmountMinor: 2900 };

describe("validatePromoCode", () => {
  it("rejects in required order", () => {
    expect(validatePromoCode(null, base).ok).toBe(false);
    expect(validatePromoCode(promo({ deletedAt: new Date() }), base)).toEqual({
      ok: false,
      reason: "deleted",
    });
    expect(validatePromoCode(promo({ active: false }), base)).toEqual({
      ok: false,
      reason: "inactive",
    });
    expect(
      validatePromoCode(promo({ expiresAt: new Date("2020-01-01") }), {
        ...base,
        now: new Date("2026-01-01"),
      }),
    ).toEqual({ ok: false, reason: "expired" });
    expect(validatePromoCode(promo({ maxRedemptions: 1, redeemedCount: 1 }), base)).toEqual({
      ok: false,
      reason: "exhausted",
    });
    expect(validatePromoCode(promo({ planKeysJson: '["business"]' }), base)).toEqual({
      ok: false,
      reason: "plan_ineligible",
    });
    expect(
      validatePromoCode(promo({ type: "FIXED", value: 500, currency: "EUR" }), base),
    ).toEqual({ ok: false, reason: "currency_mismatch" });
  });

  it("previews percent and fixed discounts", () => {
    const percent = validatePromoCode(promo({ value: 10 }), base);
    expect(percent.ok && percent.previewDiscountMinor).toBe(290);
    const fixed = validatePromoCode(promo({ type: "FIXED", value: 400, currency: "USD" }), base);
    expect(fixed.ok && fixed.previewDiscountMinor).toBe(400);
  });
});
