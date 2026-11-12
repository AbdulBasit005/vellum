import type { Metadata } from "next";
import Link from "next/link";
import { RevenueCharts } from "@/features/admin/components/revenue-charts";
import { computeChurnReport } from "@/features/admin/metrics/churn";
import { computeMrr, type SubscriptionForMrr } from "@/features/admin/revenue/mrr";
import { db } from "@/lib/db";
import { formatMoney } from "@/lib/format";
import { requirePlatformAdminPage } from "@/server/admin/session";

export const metadata: Metadata = { title: "Revenue" };

function rangeStart(range: string): Date {
  const now = new Date();
  if (range === "30d") return new Date(now.getTime() - 30 * 86400000);
  if (range === "90d") return new Date(now.getTime() - 90 * 86400000);
  if (range === "12m") return new Date(now.getTime() - 365 * 86400000);
  return new Date(0);
}

export default async function AdminRevenuePage({
  searchParams,
}: {
  searchParams: Promise<{ range?: string; currency?: string }>;
}) {
  await requirePlatformAdminPage(db);
  const params = await searchParams;
  const range = params.range ?? "90d";
  const start = rangeStart(range);

  const [subscriptions, snapshots, geo] = await Promise.all([
    db.subscription.findMany({ include: { plan: { select: { key: true } } } }),
    db.dailyMetricSnapshot.findMany({
      where: { planKey: "_all", date: { gte: start } },
      orderBy: { date: "asc" },
    }),
    db.userGeoSeen.groupBy({
      by: ["country"],
      _sum: { seenCount: true },
      orderBy: { _sum: { seenCount: "desc" } },
      take: 12,
    }),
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
  const mrr = computeMrr(forMrr);
  const currency = params.currency ?? mrr.totalsByCurrency[0]?.currency ?? "USD";
  const points = snapshots
    .filter((row) => row.currency === currency)
    .map((row) => ({
      date: row.date.toISOString().slice(0, 10),
      mrrMinor: row.mrrMinor,
      userCount: row.userCount,
    }));

  const churn = await computeChurnReport(db, start, new Date());

  return (
    <div className="grid gap-8">
      <div>
        <h1 className="font-serif text-2xl tracking-tight">Revenue</h1>
        <p className="mt-1 text-sm text-ink-muted">
          Snapshots power charts. Live MRR uses subscription snapshots only (no FX).
        </p>
        <div className="mt-3 flex flex-wrap gap-2 text-sm">
          {[
            ["30d", "30 days"],
            ["90d", "90 days"],
            ["12m", "12 months"],
            ["all", "All"],
          ].map(([value, label]) => (
            <Link
              key={value}
              href={`/admin/revenue?range=${value}&currency=${currency}`}
              className={range === value ? "text-ink" : "text-ink-muted hover:text-ink"}
            >
              {label}
            </Link>
          ))}
        </div>
      </div>

      <section className="rounded-[var(--radius-md)] border border-line bg-paper-raised p-4">
        <h2 className="text-sm font-medium">Live totals</h2>
        <ul className="mt-3 grid gap-2 text-sm">
          {mrr.totalsByCurrency.map((row) => (
            <li key={row.currency}>
              {row.currency}: MRR {formatMoney(row.mrrMinor, row.currency)} · ARR{" "}
              {formatMoney(row.arrMinor, row.currency)}
            </li>
          ))}
        </ul>
      </section>

      <section className="rounded-[var(--radius-md)] border border-line bg-paper-raised p-4">
        <RevenueCharts points={points} currency={currency} />
      </section>

      <section className="rounded-[var(--radius-md)] border border-line bg-paper-raised p-4">
        <h2 className="text-sm font-medium">Churn ({range})</h2>
        <p className="mt-2 text-sm text-ink-muted">
          Logo churn rate:{" "}
          {churn.logoChurnRate == null ? "n/a" : `${(churn.logoChurnRate * 100).toFixed(1)}%`}
        </p>
        <ul className="mt-3 grid gap-1 text-sm">
          {churn.netNewMrrByCurrency.map((row) => (
            <li key={row.currency}>
              {row.currency}: new {row.newMrrMinor} · churned {row.churnedMrrMinor} · net {row.netMinor}
            </li>
          ))}
        </ul>
      </section>

      <section className="rounded-[var(--radius-md)] border border-line bg-paper-raised p-4">
        <h2 className="text-sm font-medium">Geography (coarse)</h2>
        <ul className="mt-3 grid gap-1 text-sm">
          {geo.length === 0 ? (
            <li className="text-ink-muted">No geo headers recorded yet.</li>
          ) : (
            geo.map((row) => (
              <li key={row.country}>
                {row.country}: {row._sum.seenCount ?? 0}
              </li>
            ))
          )}
        </ul>
      </section>
    </div>
  );
}
