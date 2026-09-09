import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { PermissionDenied } from "@/components/permission-denied";
import { ReversePaymentButton } from "@/features/payments/components/payment-actions";
import { PaymentReceiptLinks } from "@/features/payments/components/payment-receipt-links";
import { getPaymentForOrg, listPaymentActivity } from "@/features/payments/service";
import {
  paymentActivityLabel,
  paymentMethodLabel,
  paymentStatusLabel,
  paymentStatusTone,
} from "@/features/payments/status";
import { db } from "@/lib/db";
import { formatDate, formatMoney } from "@/lib/format";
import { hasPermission } from "@/lib/permissions";
import { requireOrganization } from "@/server/session";

export const metadata: Metadata = { title: "Payment" };

export default async function PaymentDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const context = await requireOrganization();
  if (!hasPermission(context.role, "payments:read")) {
    return <PermissionDenied />;
  }

  const { id } = await params;
  const canRecord = hasPermission(context.role, "payments:record");
  const payment = await getPaymentForOrg(db, {
    organizationId: context.organizationId,
    paymentId: id,
  });
  if (!payment) {
    notFound();
  }

  const activity = await listPaymentActivity(db, {
    organizationId: context.organizationId,
    paymentId: id,
  });

  return (
    <div className="grid min-w-0 gap-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm text-ink-muted">
            <Link href="/payments" className="hover:underline">
              Payments
            </Link>
            <span aria-hidden="true"> / </span>
            <span className="break-words">{payment.number}</span>
          </p>
          <h2 className="mt-1 break-words font-serif text-2xl text-pretty">{payment.number}</h2>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <Badge tone={paymentStatusTone(payment.status)}>{paymentStatusLabel(payment.status)}</Badge>
            <span className="tabular text-sm text-ink-muted">
              {formatMoney(payment.amountCents, payment.currency)}
            </span>
            {payment.invoice ? (
              <Link href={`/invoices/${payment.invoice.id}`} className="text-sm text-seal hover:underline">
                {payment.invoice.number}
              </Link>
            ) : null}
            {payment.client ? (
              <Link href={`/clients/${payment.client.id}`} className="text-sm text-seal hover:underline">
                {payment.client.name}
              </Link>
            ) : null}
          </div>
        </div>
        <PaymentReceiptLinks paymentId={payment.id} />
      </div>

      <dl className="grid gap-3 border border-line bg-paper-raised p-4 text-sm md:grid-cols-2">
        <Item label="Receipt number" value={payment.number} />
        <Item label="Status" value={paymentStatusLabel(payment.status)} />
        <Item label="Amount" value={formatMoney(payment.amountCents, payment.currency)} />
        <Item label="Currency" value={payment.currency} />
        <Item label="Method" value={paymentMethodLabel(payment.method)} />
        <Item label="Received" value={formatDate(payment.receivedAt)} />
        <Item label="External reference" value={payment.reference} />
        <Item label="Recorded by" value={payment.recordedBy?.name ?? payment.recordedByName} />
        <Item label="Invoice snapshot" value={`v${payment.invoiceVersion}`} />
        <Item
          label="Balance after this payment"
          value={formatMoney(payment.balanceAfterCents, payment.currency)}
        />
        <div className="md:col-span-2">
          <dt className="text-ink-muted">Notes</dt>
          <dd className="mt-1 min-w-0 whitespace-pre-wrap break-words">{payment.notes || "—"}</dd>
        </div>
        {payment.status === "REVERSED" ? (
          <>
            <Item label="Reversed" value={payment.reversedAt ? formatDate(payment.reversedAt) : "—"} />
            <div className="md:col-span-2">
              <dt className="text-ink-muted">Reversal reason</dt>
              <dd className="mt-1 min-w-0 whitespace-pre-wrap break-words">{payment.reversalReason || "—"}</dd>
            </div>
          </>
        ) : null}
      </dl>

      <p className="max-w-2xl text-sm text-ink-muted">
        This is a manual ledger entry. Amounts are not edited in place — reverse a mistake and record a
        corrected payment.
      </p>

      {canRecord && payment.status === "RECORDED" ? <ReversePaymentButton paymentId={payment.id} /> : null}

      <section className="grid gap-2">
        <h3 className="font-serif text-lg">Activity</h3>
        {activity.length === 0 ? (
          <EmptyState title="No activity yet" description="Recording, reversals, and receipt downloads appear here." />
        ) : (
          <ol className="grid gap-2">
            {activity.map((item) => (
              <li key={item.id} className="border border-line bg-paper-raised px-3 py-2 text-sm">
                <p className="font-medium">{paymentActivityLabel(item.action)}</p>
                <p className="text-ink-muted">
                  {item.actor?.name ?? "System"} · {formatDate(item.createdAt)}
                </p>
              </li>
            ))}
          </ol>
        )}
      </section>
    </div>
  );
}

function Item({ label, value }: { label: string; value: string | null | undefined }) {
  return (
    <div className="min-w-0">
      <dt className="text-ink-muted">{label}</dt>
      <dd className="mt-1 break-words">{value || "—"}</dd>
    </div>
  );
}
