import Link from "next/link";
import { formatMoney } from "@/lib/format";
import type { DashboardCurrencyMoney } from "@/features/dashboard/service";

export function DashboardMoneyByCurrency({ rows }: { rows: DashboardCurrencyMoney[] }) {
  if (rows.length === 0) return null;

  return (
    <section
      className="border border-line bg-paper-raised px-4 py-4"
      aria-labelledby="dashboard-money-heading"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h2 id="dashboard-money-heading" className="font-serif text-xl">
          Money by currency
        </h2>
        <p className="text-xs text-ink-muted">No conversion — each currency is separate.</p>
      </div>
      <div className="mt-3 overflow-x-auto border-t border-line">
        <table className="w-full min-w-[28rem] text-left text-sm">
          <thead className="bg-paper-sunken text-ink-muted">
            <tr>
              <th scope="col" className="px-0 py-2 pr-3 font-medium">
                Currency
              </th>
              <th scope="col" className="px-3 py-2 text-right font-medium">
                Earned
              </th>
              <th scope="col" className="px-3 py-2 text-right font-medium">
                Coming
              </th>
              <th scope="col" className="px-0 py-2 pl-3 text-right font-medium">
                Invoiced
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {rows.map((row) => (
              <tr key={row.currency}>
                <th scope="row" className="px-0 py-2.5 pr-3 text-left font-medium tabular text-ink">
                  {row.currency}
                </th>
                <td className="px-3 py-2.5 text-right tabular">
                  <Link
                    href="/payments"
                    className="text-seal underline-offset-2 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-seal"
                  >
                    {formatMoney(row.earnedThisMonthCents, row.currency)}
                  </Link>
                </td>
                <td className="px-3 py-2.5 text-right tabular">
                  <Link
                    href="/invoices?status=ISSUED"
                    className="text-seal underline-offset-2 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-seal"
                  >
                    {formatMoney(row.outstandingCents, row.currency)}
                  </Link>
                </td>
                <td className="px-0 py-2.5 pl-3 text-right tabular">
                  <Link
                    href="/invoices"
                    className="text-seal underline-offset-2 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-seal"
                  >
                    {formatMoney(row.invoicedThisMonthCents, row.currency)}
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
