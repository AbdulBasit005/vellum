import type { Metadata } from "next";
import { seedPlansAction } from "@/features/admin/actions";
import { AdminFormButton } from "@/features/admin/components/admin-form-button";
import { ensureDefaultPlans } from "@/features/admin/billing/seed-plans";
import { parseEntitlementsJson } from "@/server/billing/entitlements";
import { db } from "@/lib/db";
import { formatMoney } from "@/lib/format";
import { requirePlatformAdminPage } from "@/server/admin/session";

export const metadata: Metadata = { title: "Plans" };

export default async function AdminPlansPage() {
  await requirePlatformAdminPage(db);
  await ensureDefaultPlans(db);
  const plans = await db.plan.findMany({ orderBy: { sortOrder: "asc" } });
  const counts = await db.subscription.groupBy({
    by: ["planId", "status"],
    _count: { _all: true },
  });

  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-serif text-2xl tracking-tight">Plans</h1>
          <p className="mt-1 text-sm text-ink-muted">
            Catalog entitlements. Subscriptions snapshot price at assignment time.
          </p>
        </div>
        <form action={seedPlansAction}>
          <AdminFormButton>Refresh catalog seeds</AdminFormButton>
        </form>
      </div>

      <div className="grid gap-4">
        {plans.map((plan) => {
          const entitlements = parseEntitlementsJson(plan.entitlementsJson);
          const active = counts
            .filter((row) => row.planId === plan.id && (row.status === "ACTIVE" || row.status === "PAST_DUE"))
            .reduce((sum, row) => sum + row._count._all, 0);
          return (
            <article key={plan.id} className="rounded-[var(--radius-md)] border border-line bg-paper-raised p-4">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="font-medium">
                  {plan.name} <span className="text-ink-faint">({plan.key})</span>
                </h2>
                <p className="text-sm">
                  {formatMoney(plan.amountMinor, plan.currency)} · {active} active
                </p>
              </div>
              <p className="mt-1 text-xs text-ink-muted">
                Intervals: {(JSON.parse(plan.intervalOptions) as string[]).join(", ")}
              </p>
              <ul className="mt-3 grid gap-1 text-xs text-ink-muted sm:grid-cols-2 lg:grid-cols-3">
                {Object.entries(entitlements).map(([key, value]) => (
                  <li key={key}>
                    <span className="text-ink">{key}</span>: {String(value)}
                  </li>
                ))}
              </ul>
            </article>
          );
        })}
      </div>
    </div>
  );
}
