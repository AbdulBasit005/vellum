/** Include PAST_DUE subscriptions in MRR (single named constant). */
export const INCLUDE_PAST_DUE_IN_MRR = true;

export type BillingInterval = "MONTHLY" | "QUARTERLY" | "YEARLY";
export type DiscountType = "PERCENT" | "FIXED";
export type DiscountDuration = "ONCE" | "REPEATING" | "FOREVER";

export type SubscriptionForMrr = {
  id: string;
  planKey: string;
  status: string;
  interval: BillingInterval | string;
  amountMinor: number;
  currency: string;
  discountType?: DiscountType | string | null;
  discountValue?: number | null;
  discountCurrency?: string | null;
  discountDuration?: DiscountDuration | string | null;
  discountEndsAt?: Date | null;
};

export type MrrBreakdownRow = {
  planKey: string;
  currency: string;
  mrrMinor: number;
  subscriptionCount: number;
};

export type MrrResult = {
  byPlanCurrency: MrrBreakdownRow[];
  totalsByCurrency: { currency: string; mrrMinor: number; arrMinor: number }[];
  multiCurrency: boolean;
  trialCount: number;
};

function roundHalfUp(value: number): number {
  return Math.sign(value) * Math.floor(Math.abs(value) + 0.5);
}

/** Normalize list price for the interval into monthly minor units (exact rational). */
export function normalizeToMonthlyMinor(amountMinor: number, interval: string): number {
  if (interval === "MONTHLY") return amountMinor;
  if (interval === "QUARTERLY") return amountMinor / 3;
  if (interval === "YEARLY") return amountMinor / 12;
  return amountMinor;
}

export function discountStillActive(
  sub: Pick<SubscriptionForMrr, "discountDuration" | "discountEndsAt">,
  now: Date,
): boolean {
  if (!sub.discountDuration) return false;
  if (sub.discountDuration === "FOREVER") return true;
  if (!sub.discountEndsAt) return false;
  return sub.discountEndsAt.getTime() > now.getTime();
}

/**
 * Apply discount to the interval amount, then caller normalizes to monthly.
 * FIXED discounts require matching currency (caller should pre-filter).
 */
export function applyDiscountToAmount(
  amountMinor: number,
  sub: Pick<SubscriptionForMrr, "discountType" | "discountValue" | "discountCurrency" | "currency">,
): number {
  if (!sub.discountType || sub.discountValue == null) return amountMinor;
  if (sub.discountType === "PERCENT") {
    const pct = Math.min(100, Math.max(0, sub.discountValue));
    return amountMinor * (1 - pct / 100);
  }
  if (sub.discountType === "FIXED") {
    if (sub.discountCurrency && sub.discountCurrency !== sub.currency) return amountMinor;
    return Math.max(0, amountMinor - sub.discountValue);
  }
  return amountMinor;
}

export function subscriptionCountsInMrr(status: string): boolean {
  if (status === "ACTIVE") return true;
  if (status === "PAST_DUE") return INCLUDE_PAST_DUE_IN_MRR;
  return false;
}

export function monthlyMrrForSubscription(sub: SubscriptionForMrr, now = new Date()): number {
  if (!subscriptionCountsInMrr(sub.status)) return 0;
  let amount = sub.amountMinor;
  if (discountStillActive(sub, now)) {
    amount = applyDiscountToAmount(amount, sub);
  }
  return normalizeToMonthlyMinor(amount, sub.interval);
}

export function computeMrr(subscriptions: SubscriptionForMrr[], now = new Date()): MrrResult {
  type Acc = { exact: number; count: number };
  const buckets = new Map<string, Acc>();
  let trialCount = 0;

  for (const sub of subscriptions) {
    if (sub.status === "TRIALING") trialCount += 1;
    if (!subscriptionCountsInMrr(sub.status)) continue;
    const key = `${sub.planKey}::${sub.currency}`;
    const exact = monthlyMrrForSubscription(sub, now);
    const current = buckets.get(key) ?? { exact: 0, count: 0 };
    current.exact += exact;
    current.count += 1;
    buckets.set(key, current);
  }

  const byPlanCurrency: MrrBreakdownRow[] = [];
  const currencyExact = new Map<string, number>();

  for (const [key, acc] of buckets) {
    const [planKey, currency] = key.split("::") as [string, string];
    const mrrMinor = roundHalfUp(acc.exact);
    byPlanCurrency.push({
      planKey,
      currency,
      mrrMinor,
      subscriptionCount: acc.count,
    });
    currencyExact.set(currency, (currencyExact.get(currency) ?? 0) + acc.exact);
  }

  byPlanCurrency.sort((a, b) => a.currency.localeCompare(b.currency) || a.planKey.localeCompare(b.planKey));

  const totalsByCurrency = [...currencyExact.entries()]
    .map(([currency, exact]) => {
      const mrrMinor = byPlanCurrency
        .filter((row) => row.currency === currency)
        .reduce((sum, row) => sum + row.mrrMinor, 0);
      const arrMinor = roundHalfUp(exact * 12);
      return { currency, mrrMinor, arrMinor };
    })
    .sort((a, b) => a.currency.localeCompare(b.currency));

  return {
    byPlanCurrency,
    totalsByCurrency,
    multiCurrency: totalsByCurrency.length > 1,
    trialCount,
  };
}
