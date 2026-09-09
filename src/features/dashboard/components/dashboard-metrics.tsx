import Link from "next/link";
import { formatMoney } from "@/lib/format";
import type { DashboardMetric } from "@/features/dashboard/service";

export function DashboardMetrics({ metrics }: { metrics: DashboardMetric[] }) {
  if (metrics.length === 0) return null;

  return (
    <section aria-labelledby="dashboard-metrics-heading">
      <h2 id="dashboard-metrics-heading" className="sr-only">
        Workspace totals
      </h2>
      <ul className="grid min-w-0 gap-px overflow-hidden border border-line bg-line sm:grid-cols-2 lg:grid-cols-4">
        {metrics.map((metric) => (
          <li key={metric.key} className="min-w-0 bg-paper-raised">
            <Link
              href={metric.href}
              className="block h-full px-4 py-3 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-seal"
            >
              <p className="text-xs font-medium text-ink-muted">{metric.label}</p>
              <p className="mt-1 break-all font-serif text-2xl tabular tracking-tight text-ink">
                {metric.format === "money"
                  ? formatMoney(metric.value, metric.currency)
                  : metric.value.toLocaleString("en")}
              </p>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
