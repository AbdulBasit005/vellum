import type { PrismaClient } from "@prisma/client";

export type ChurnReport = {
  periodStart: Date;
  periodEnd: Date;
  logoChurnRate: number | null;
  revenueChurnMinorByCurrency: { currency: string; churnedMrrMinor: number }[];
  netNewMrrByCurrency: {
    currency: string;
    newMrrMinor: number;
    expansionMrrMinor: number;
    contractionMrrMinor: number;
    churnedMrrMinor: number;
    netMinor: number;
  }[];
};

/**
 * Churn from SubscriptionEvent MRR snapshots in the window.
 * Logo churn = orgs that moved to CANCELED / had CANCELED event ÷ starting active logos.
 */
export async function computeChurnReport(
  client: PrismaClient,
  periodStart: Date,
  periodEnd: Date,
): Promise<ChurnReport> {
  const events = await client.subscriptionEvent.findMany({
    where: {
      occurredAt: { gte: periodStart, lt: periodEnd },
    },
    orderBy: { occurredAt: "asc" },
  });

  const startingActive = await client.subscription.count({
    where: {
      status: { in: ["ACTIVE", "PAST_DUE"] },
      startedAt: { lt: periodStart },
      OR: [{ canceledAt: null }, { canceledAt: { gte: periodStart } }],
    },
  });

  const canceledOrgIds = new Set(
    events.filter((event) => event.type === "CANCELED" || event.toStatus === "CANCELED").map((e) => e.organizationId),
  );

  const logoChurnRate =
    startingActive > 0 ? canceledOrgIds.size / startingActive : null;

  const byCurrency = new Map<
    string,
    { newMrrMinor: number; expansionMrrMinor: number; contractionMrrMinor: number; churnedMrrMinor: number }
  >();

  for (const event of events) {
    const bucket = byCurrency.get(event.currency) ?? {
      newMrrMinor: 0,
      expansionMrrMinor: 0,
      contractionMrrMinor: 0,
      churnedMrrMinor: 0,
    };
    if (event.type === "CREATED") {
      bucket.newMrrMinor += event.mrrMinorSnapshot;
    } else if (event.type === "CANCELED" || event.toStatus === "CANCELED") {
      bucket.churnedMrrMinor += event.mrrMinorSnapshot;
    } else if (event.type === "PLAN_CHANGED") {
      // Without prior snapshot on the event, treat positive as expansion placeholder via metadata later.
      // Conservative: ignore unsigned delta when from snapshot missing.
    }
    byCurrency.set(event.currency, bucket);
  }

  const netNewMrrByCurrency = [...byCurrency.entries()].map(([currency, row]) => ({
    currency,
    ...row,
    netMinor: row.newMrrMinor + row.expansionMrrMinor - row.contractionMrrMinor - row.churnedMrrMinor,
  }));

  return {
    periodStart,
    periodEnd,
    logoChurnRate,
    revenueChurnMinorByCurrency: netNewMrrByCurrency.map((row) => ({
      currency: row.currency,
      churnedMrrMinor: row.churnedMrrMinor,
    })),
    netNewMrrByCurrency,
  };
}
