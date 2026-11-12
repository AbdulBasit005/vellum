import type { Metadata } from "next";
import { db } from "@/lib/db";
import { formatMoney } from "@/lib/format";
import { requirePlatformAdminPage } from "@/server/admin/session";

export const metadata: Metadata = { title: "Failed payments" };

export default async function AdminPaymentsPage() {
  await requirePlatformAdminPage(db);
  const [pastDue, failed] = await Promise.all([
    db.subscription.findMany({
      where: { status: "PAST_DUE" },
      include: {
        organization: { select: { name: true, slug: true } },
        plan: { select: { key: true, name: true } },
      },
      orderBy: { currentPeriodEnd: "asc" },
      take: 100,
    }),
    db.billingPaymentAttempt.findMany({
      where: { status: "FAILED" },
      include: {
        subscription: {
          include: {
            organization: { select: { name: true } },
            plan: { select: { key: true } },
          },
        },
      },
      orderBy: { attemptedAt: "desc" },
      take: 100,
    }),
  ]);

  const now = Date.now();

  return (
    <div className="grid gap-8">
      <div>
        <h1 className="font-serif text-2xl tracking-tight">Failed payments</h1>
        <p className="mt-1 text-sm text-ink-muted">
          Manual ledger of PAST_DUE subscriptions and failed billing attempts (no gateway).
        </p>
      </div>

      <section className="grid gap-3">
        <h2 className="text-sm font-medium">Past due subscriptions</h2>
        <div className="overflow-x-auto rounded-[var(--radius-md)] border border-line">
          <table className="min-w-full text-left text-sm">
            <thead className="bg-paper-sunken text-ink-muted">
              <tr>
                <th className="px-3 py-2 font-medium">Organization</th>
                <th className="px-3 py-2 font-medium">Plan</th>
                <th className="px-3 py-2 font-medium">Amount</th>
                <th className="px-3 py-2 font-medium">Days overdue</th>
              </tr>
            </thead>
            <tbody>
              {pastDue.length === 0 ? (
                <tr>
                  <td className="px-3 py-3 text-ink-muted" colSpan={4}>
                    None
                  </td>
                </tr>
              ) : (
                pastDue.map((row) => (
                  <tr key={row.id} className="border-t border-line">
                    <td className="px-3 py-3">{row.organization.name}</td>
                    <td className="px-3 py-3">{row.plan.name}</td>
                    <td className="px-3 py-3">{formatMoney(row.amountMinor, row.currency)}</td>
                    <td className="px-3 py-3">
                      {Math.max(0, Math.floor((now - row.currentPeriodEnd.getTime()) / 86400000))}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      <section className="grid gap-3">
        <h2 className="text-sm font-medium">Recent failed attempts</h2>
        <div className="overflow-x-auto rounded-[var(--radius-md)] border border-line">
          <table className="min-w-full text-left text-sm">
            <thead className="bg-paper-sunken text-ink-muted">
              <tr>
                <th className="px-3 py-2 font-medium">When</th>
                <th className="px-3 py-2 font-medium">Organization</th>
                <th className="px-3 py-2 font-medium">Amount</th>
                <th className="px-3 py-2 font-medium">Failure</th>
              </tr>
            </thead>
            <tbody>
              {failed.length === 0 ? (
                <tr>
                  <td className="px-3 py-3 text-ink-muted" colSpan={4}>
                    None
                  </td>
                </tr>
              ) : (
                failed.map((row) => (
                  <tr key={row.id} className="border-t border-line">
                    <td className="px-3 py-3">{row.attemptedAt.toISOString()}</td>
                    <td className="px-3 py-3">{row.subscription.organization.name}</td>
                    <td className="px-3 py-3">{formatMoney(row.amountMinor, row.currency)}</td>
                    <td className="px-3 py-3">{row.failureCode ?? "—"}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
