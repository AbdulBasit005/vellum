import Link from "next/link";
import { EmptyState } from "@/components/ui/empty-state";
import { DashboardActivity } from "@/features/dashboard/components/dashboard-activity";
import { DashboardAttention } from "@/features/dashboard/components/dashboard-attention";
import { DashboardBuckets } from "@/features/dashboard/components/dashboard-buckets";
import { DashboardMetrics } from "@/features/dashboard/components/dashboard-metrics";
import { DashboardMoneyByCurrency } from "@/features/dashboard/components/dashboard-money";
import type { getDashboardSnapshot } from "@/features/dashboard/service";

type Snapshot = Awaited<ReturnType<typeof getDashboardSnapshot>>;

export function DashboardView({ snapshot }: { snapshot: Snapshot }) {
  return (
    <div className="grid min-w-0 gap-4 overflow-x-hidden">
      <p className="text-sm text-ink-muted">
        Live totals from this organization. Nothing here is stored separately from contracts, invoices,
        payments, or activity.
      </p>

      {snapshot.empty ? (
        <EmptyState
          title="Your workspace is ready"
          description="Create a client, then draft a contract. Totals and attention items will appear as work starts."
          action={
            <Link
              href="/clients/new"
              className="inline-flex h-10 items-center rounded-[var(--radius-md)] bg-seal px-3 text-sm font-medium text-paper-raised hover:bg-seal-hover"
            >
              Create client
            </Link>
          }
        />
      ) : null}

      <DashboardMetrics metrics={snapshot.metrics} />
      {snapshot.moneyByCurrency.length > 0 ? (
        <div className="grid gap-4 lg:grid-cols-2">
          <DashboardMoneyByCurrency rows={snapshot.moneyByCurrency} />
          <DashboardAttention items={snapshot.attention} />
        </div>
      ) : (
        <DashboardAttention items={snapshot.attention} />
      )}
      <div className="grid gap-4 lg:grid-cols-2">
        <DashboardBuckets
          title="Contracts"
          headingId="dashboard-contracts-heading"
          buckets={snapshot.contractBuckets}
        />
        <DashboardBuckets
          title="Invoices"
          headingId="dashboard-finance-heading"
          buckets={snapshot.financeBuckets}
        />
      </div>
      <DashboardActivity items={snapshot.recentActivity} canRead={snapshot.canReadActivity} />
    </div>
  );
}
