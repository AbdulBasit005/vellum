import type { Metadata } from "next";
import Link from "next/link";
import { captureMetricsAction } from "@/features/admin/actions";
import { AdminFormButton } from "@/features/admin/components/admin-form-button";
import { adminNavModules } from "@/features/admin/registry";
import { computeMrr, type SubscriptionForMrr } from "@/features/admin/revenue/mrr";
import { db } from "@/lib/db";
import { requirePlatformAdminPage } from "@/server/admin/session";
import { formatMoney } from "@/lib/format";

export const metadata: Metadata = { title: "Overview" };

export default async function AdminOverviewPage() {
  await requirePlatformAdminPage(db);
  const [subscriptions, orgCount, userCount, pastDue] = await Promise.all([
    db.subscription.findMany({ include: { plan: { select: { key: true } } } }),
    db.organization.count(),
    db.user.count(),
    db.subscription.count({ where: { status: "PAST_DUE" } }),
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

  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-serif text-2xl tracking-tight">Overview</h1>
          <p className="mt-1 text-sm text-ink-muted">
            Platform command center — billing metrics are manual until a payment provider is connected.
          </p>
        </div>
        <form action={captureMetricsAction}>
          <AdminFormButton>Capture daily snapshot</AdminFormButton>
        </form>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Organizations" value={String(orgCount)} />
        <Stat label="Users" value={String(userCount)} />
        <Stat label="Past due" value={String(pastDue)} />
        <Stat label="Trials" value={String(mrr.trialCount)} />
      </div>

      <section className="rounded-[var(--radius-md)] border border-line bg-paper-raised p-4">
        <h2 className="text-sm font-medium">MRR by currency</h2>
        {mrr.multiCurrency ? (
          <p className="mt-1 text-xs text-warning">Multiple currencies — no FX conversion in v1.</p>
        ) : null}
        <ul className="mt-3 grid gap-2 text-sm">
          {mrr.totalsByCurrency.length === 0 ? (
            <li className="text-ink-muted">No billable subscriptions yet.</li>
          ) : (
            mrr.totalsByCurrency.map((row) => (
              <li key={row.currency} className="flex justify-between gap-4">
                <span>{row.currency} MRR</span>
                <span className="font-medium">
                  {formatMoney(row.mrrMinor, row.currency)} · ARR {formatMoney(row.arrMinor, row.currency)}
                </span>
              </li>
            ))
          )}
        </ul>
        <p className="mt-3 text-sm">
          <Link href="/admin/revenue" className="text-seal underline-offset-2 hover:underline">
            Revenue charts
          </Link>
        </p>
      </section>

      <section className="rounded-[var(--radius-md)] border border-line bg-paper-raised p-4">
        <h2 className="text-sm font-medium">Modules</h2>
        <ul className="mt-3 flex flex-wrap gap-3 text-sm">
          {adminNavModules().map((module) => (
            <li key={module.key}>
              <Link href={module.route} className="text-ink-muted hover:text-ink">
                {module.label}
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-[var(--radius-md)] border border-line bg-paper-raised p-4">
      <p className="text-xs uppercase tracking-wide text-ink-faint">{label}</p>
      <p className="mt-2 font-serif text-2xl">{value}</p>
    </div>
  );
}
