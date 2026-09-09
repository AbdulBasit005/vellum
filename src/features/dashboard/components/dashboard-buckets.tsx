import Link from "next/link";
import type { DashboardBucket } from "@/features/dashboard/service";

export function DashboardBuckets({
  title,
  headingId,
  buckets,
}: {
  title: string;
  headingId: string;
  buckets: DashboardBucket[];
}) {
  if (buckets.length === 0) return null;

  return (
    <section className="border border-line bg-paper-raised px-4 py-4" aria-labelledby={headingId}>
      <h2 id={headingId} className="font-serif text-xl">
        {title}
      </h2>
      <ul className="mt-3 grid gap-2 sm:grid-cols-2">
        {buckets.map((bucket) => (
          <li key={bucket.key}>
            <Link
              href={bucket.href}
              className="flex min-w-0 items-baseline justify-between gap-3 border border-line px-3 py-2 text-sm hover:border-line-strong focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-seal"
            >
              <span className="min-w-0 break-words">{bucket.label}</span>
              <span className="tabular text-ink-muted">{bucket.count}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
