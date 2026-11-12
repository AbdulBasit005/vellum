import type { PrismaClient } from "@prisma/client";
import { computeMrr, type SubscriptionForMrr } from "@/features/admin/revenue/mrr";

function utcMidnight(date = new Date()): Date {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
}

/** Build today's DailyMetricSnapshot rows from live subscriptions + user count. */
export async function captureDailyMetricSnapshot(client: PrismaClient, at = new Date()) {
  const date = utcMidnight(at);
  const [subscriptions, userCount] = await Promise.all([
    client.subscription.findMany({
      include: { plan: { select: { key: true } } },
    }),
    client.user.count({ where: { accountStatus: { not: "DELETION_SCHEDULED" } } }),
  ]);

  const forMrr: SubscriptionForMrr[] = subscriptions.map((row) => ({
    id: row.id,
    planKey: row.plan.key,
    status: row.status,
    interval: row.interval,
    amountMinor: row.amountMinor,
    currency: row.currency,
    discountType: row.discountType,
    discountValue: row.discountValue,
    discountCurrency: row.discountCurrency,
    discountDuration: row.discountDuration,
    discountEndsAt: row.discountEndsAt,
  }));

  const mrr = computeMrr(forMrr, at);
  const rows = [];

  for (const total of mrr.totalsByCurrency) {
    rows.push(
      await client.dailyMetricSnapshot.upsert({
        where: {
          date_currency_planKey: {
            date,
            currency: total.currency,
            planKey: "_all",
          },
        },
        create: {
          date,
          currency: total.currency,
          planKey: "_all",
          mrrMinor: total.mrrMinor,
          activeCount: forMrr.filter(
            (s) => s.currency === total.currency && (s.status === "ACTIVE" || s.status === "PAST_DUE"),
          ).length,
          newMrrMinor: 0,
          expansionMrrMinor: 0,
          contractionMrrMinor: 0,
          churnedMrrMinor: 0,
          userCount,
        },
        update: {
          mrrMinor: total.mrrMinor,
          activeCount: forMrr.filter(
            (s) => s.currency === total.currency && (s.status === "ACTIVE" || s.status === "PAST_DUE"),
          ).length,
          userCount,
        },
      }),
    );
  }

  for (const row of mrr.byPlanCurrency) {
    rows.push(
      await client.dailyMetricSnapshot.upsert({
        where: {
          date_currency_planKey: {
            date,
            currency: row.currency,
            planKey: row.planKey,
          },
        },
        create: {
          date,
          currency: row.currency,
          planKey: row.planKey,
          mrrMinor: row.mrrMinor,
          activeCount: row.subscriptionCount,
          newMrrMinor: 0,
          expansionMrrMinor: 0,
          contractionMrrMinor: 0,
          churnedMrrMinor: 0,
          userCount,
        },
        update: {
          mrrMinor: row.mrrMinor,
          activeCount: row.subscriptionCount,
          userCount,
        },
      }),
    );
  }

  return rows;
}
