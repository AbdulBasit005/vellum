import Link from "next/link";
import { EmptyState } from "@/components/ui/empty-state";
import { formatDateTimeUtc } from "@/lib/format";
import type { getDashboardSnapshot } from "@/features/dashboard/service";

type Snapshot = Awaited<ReturnType<typeof getDashboardSnapshot>>;

export function DashboardActivity({
  items,
  canRead,
}: {
  items: Snapshot["recentActivity"];
  canRead: boolean;
}) {
  if (!canRead) {
    return (
      <section className="border border-line bg-paper-raised px-4 py-4" aria-labelledby="dashboard-activity-heading">
        <h2 id="dashboard-activity-heading" className="font-serif text-xl">
          Recent activity
        </h2>
        <p className="mt-2 text-sm text-ink-muted">
          You do not have permission to view the organization activity log.
        </p>
      </section>
    );
  }

  return (
    <section className="border border-line bg-paper-raised px-4 py-4" aria-labelledby="dashboard-activity-heading">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="dashboard-activity-heading" className="font-serif text-xl">
          Recent activity
        </h2>
        <Link href="/activity" className="text-sm text-seal underline-offset-2 hover:underline">
          View all
        </Link>
      </div>
      {items.length === 0 ? (
        <div className="mt-3">
          <EmptyState
            title="No activity yet"
            description="Events appear here as clients, contracts, invoices, and payments change."
          />
        </div>
      ) : (
        <ol className="mt-3 divide-y divide-line border-t border-line">
          {items.map((item) => (
            <li key={item.id} className="min-w-0 py-3">
              <div className="flex min-w-0 flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                {item.href ? (
                  <Link href={item.href} className="min-w-0 break-words font-medium text-seal hover:underline">
                    {item.headline}
                  </Link>
                ) : (
                  <p className="min-w-0 break-words font-medium">{item.headline}</p>
                )}
                <time className="shrink-0 text-xs tabular text-ink-muted" dateTime={item.createdAt}>
                  {formatDateTimeUtc(item.createdAt)}
                </time>
              </div>
              <p className="mt-1 text-sm text-ink-muted">
                {item.actionLabel} · {item.entityTypeLabel}
                {item.actorName ? ` · ${item.actorName}` : ""}
              </p>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
