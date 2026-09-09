import Link from "next/link";
import type { DashboardAttentionItem } from "@/features/dashboard/service";

export function DashboardAttention({ items }: { items: DashboardAttentionItem[] }) {
  return (
    <section className="border border-line bg-paper-raised px-4 py-4" aria-labelledby="dashboard-attention-heading">
      <h2 id="dashboard-attention-heading" className="font-serif text-xl">
        Needs attention
      </h2>
      {items.length === 0 ? (
        <p className="mt-2 text-sm text-ink-muted">Nothing needs attention right now.</p>
      ) : (
        <ul className="mt-3 divide-y divide-line border-t border-line">
          {items.map((item) => (
            <li key={item.key}>
              <Link
                href={item.href}
                className="flex min-w-0 items-baseline justify-between gap-3 py-2.5 text-sm hover:text-seal focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-seal"
              >
                <span className="min-w-0 break-words">{item.label}</span>
                <span className="tabular text-ink-muted">{item.count}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
