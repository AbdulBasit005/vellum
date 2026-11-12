export type PromoType = "PERCENT" | "FIXED";
export type PromoDiscountDuration = "ONCE" | "REPEATING" | "FOREVER";

export type PromoForValidation = {
  code: string;
  type: PromoType | string;
  value: number;
  currency: string | null;
  expiresAt: Date | null;
  maxRedemptions: number | null;
  redeemedCount: number;
  planKeysJson: string | null;
  discountDuration: PromoDiscountDuration | string;
  repeatingMonths: number | null;
  active: boolean;
  deletedAt: Date | null;
};

export type PromoRejectionReason =
  | "not_found"
  | "deleted"
  | "inactive"
  | "expired"
  | "exhausted"
  | "plan_ineligible"
  | "currency_mismatch";

export type PromoValidationOk = {
  ok: true;
  code: string;
  type: PromoType;
  value: number;
  currency: string | null;
  discountDuration: PromoDiscountDuration;
  repeatingMonths: number | null;
  previewDiscountMinor: number | null;
  previewPercent: number | null;
};

export type PromoValidationResult = PromoValidationOk | { ok: false; reason: PromoRejectionReason };

function parsePlanKeys(json: string | null): string[] | null {
  if (!json) return null;
  try {
    const parsed: unknown = JSON.parse(json);
    if (!Array.isArray(parsed)) return null;
    return parsed.filter((item): item is string => typeof item === "string");
  } catch {
    return null;
  }
}

/** Pure / read-only promo validation. Order is fixed by product spec. */
export function validatePromoCode(
  promo: PromoForValidation | null | undefined,
  input: { planKey: string; currency: string; listAmountMinor: number; now?: Date },
): PromoValidationResult {
  if (!promo) return { ok: false, reason: "not_found" };
  if (promo.deletedAt) return { ok: false, reason: "deleted" };
  if (!promo.active) return { ok: false, reason: "inactive" };

  const now = input.now ?? new Date();
  if (promo.expiresAt && promo.expiresAt.getTime() <= now.getTime()) {
    return { ok: false, reason: "expired" };
  }
  if (promo.maxRedemptions != null && promo.redeemedCount >= promo.maxRedemptions) {
    return { ok: false, reason: "exhausted" };
  }

  const planKeys = parsePlanKeys(promo.planKeysJson);
  if (planKeys && !planKeys.includes(input.planKey)) {
    return { ok: false, reason: "plan_ineligible" };
  }

  if (promo.type === "FIXED") {
    if (!promo.currency || promo.currency !== input.currency) {
      return { ok: false, reason: "currency_mismatch" };
    }
  }

  const type = promo.type === "FIXED" ? "FIXED" : "PERCENT";
  const duration =
    promo.discountDuration === "REPEATING" || promo.discountDuration === "FOREVER"
      ? promo.discountDuration
      : "ONCE";

  if (type === "PERCENT") {
    const percent = Math.min(100, Math.max(1, promo.value));
    return {
      ok: true,
      code: promo.code,
      type,
      value: percent,
      currency: null,
      discountDuration: duration,
      repeatingMonths: promo.repeatingMonths,
      previewDiscountMinor: Math.round((input.listAmountMinor * percent) / 100),
      previewPercent: percent,
    };
  }

  return {
    ok: true,
    code: promo.code,
    type,
    value: promo.value,
    currency: promo.currency,
    discountDuration: duration,
    repeatingMonths: promo.repeatingMonths,
    previewDiscountMinor: Math.min(input.listAmountMinor, promo.value),
    previewPercent: null,
  };
}
