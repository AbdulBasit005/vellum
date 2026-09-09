import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { Table, THead, Th, Td } from "@/components/ui/table";
import { PermissionDenied } from "@/components/permission-denied";
import { IssueInvoiceButton, VoidInvoiceButton } from "@/features/invoices/components/invoice-actions";
import { InvoiceDocumentLinks } from "@/features/invoices/components/invoice-document-links";
import { getInvoiceDetailForOrg, listInvoiceActivity } from "@/features/invoices/service";
import {
  invoiceActivityLabel,
  invoiceDisplayStatus,
  invoiceStatusLabel,
  invoiceStatusTone,
} from "@/features/invoices/status";
import { bpsToPercentInput, milliToInput } from "@/features/invoices/money";
import { paymentMethodLabel, paymentStatusLabel, paymentStatusTone } from "@/features/payments/status";
import { bankAccountsDisplayLines, resolveInvoiceBankAccounts } from "@/lib/bank-payment";
import { db } from "@/lib/db";
import { formatDate, formatMoney } from "@/lib/format";
import { hasPermission } from "@/lib/permissions";
import { requireOrganization } from "@/server/session";

export const metadata: Metadata = { title: "Invoice" };

export default async function InvoiceDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const context = await requireOrganization();
  if (!hasPermission(context.role, "invoices:read")) {
    return <PermissionDenied />;
  }

  const { id } = await params;
  const canWrite = hasPermission(context.role, "invoices:write");
  const canRecord = hasPermission(context.role, "payments:record");
  const invoice = await getInvoiceDetailForOrg(db, {
    organizationId: context.organizationId,
    invoiceId: id,
  });
  if (!invoice) {
    notFound();
  }

  const displayStatus = invoiceDisplayStatus(invoice);
  const issuedSnapshot = invoice.versions.find((version) => version.version === invoice.currentVersion);
  const activity = await listInvoiceActivity(db, {
    organizationId: context.organizationId,
    invoiceId: id,
  });

  return (
    <div className="grid min-w-0 gap-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm text-ink-muted">
            <Link href="/invoices" className="hover:underline">
              Invoices
            </Link>
            <span aria-hidden="true"> / </span>
            <span className="break-words">{invoice.number}</span>
          </p>
          <h2 className="mt-1 break-words font-serif text-2xl text-pretty">{invoice.number}</h2>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <Badge tone={invoiceStatusTone(displayStatus)}>{invoiceStatusLabel(displayStatus)}</Badge>
            <span className="tabular text-sm text-ink-muted">
              {formatMoney(invoice.totalCents, invoice.currency)}
            </span>
            {invoice.client ? (
              <Link href={`/clients/${invoice.client.id}`} className="text-sm text-seal hover:underline">
                {invoice.client.name}
              </Link>
            ) : null}
            {invoice.contract ? (
              <Link href={`/contracts/${invoice.contract.id}`} className="text-sm text-seal hover:underline">
                {invoice.contract.title}
              </Link>
            ) : null}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {issuedSnapshot ? (
            <InvoiceDocumentLinks invoiceId={invoice.id} version={issuedSnapshot.version} />
          ) : null}
          {canWrite && invoice.status === "DRAFT" ? (
            <>
              <Link
                href={`/invoices/${invoice.id}/edit`}
                className="inline-flex h-10 shrink-0 items-center rounded-[var(--radius-md)] border border-line bg-paper-raised px-3 text-sm font-medium hover:border-line-strong"
              >
                Edit draft
              </Link>
              <IssueInvoiceButton invoiceId={invoice.id} />
            </>
          ) : null}
          {canWrite && invoice.status === "ISSUED" ? <VoidInvoiceButton invoiceId={invoice.id} /> : null}
          {canRecord && (invoice.status === "ISSUED" || invoice.status === "PARTIALLY_PAID") ? (
            <Link
              href={`/payments/new?invoiceId=${encodeURIComponent(invoice.id)}`}
              className="inline-flex h-10 shrink-0 items-center rounded-[var(--radius-md)] bg-seal px-3 text-sm font-medium text-paper-raised hover:bg-seal-hover"
            >
              Record payment
            </Link>
          ) : null}
        </div>
      </div>

      <dl className="grid gap-3 border border-line bg-paper-raised p-4 text-sm md:grid-cols-2">
        <Item label="Number" value={invoice.number} />
        <Item label="Client" value={invoice.client?.name} />
        <Item label="Contract" value={invoice.contract?.title} />
        <Item label="Currency" value={invoice.currency} />
        <Item label="Issue date" value={invoice.issuedAt ? formatDate(invoice.issuedAt) : "—"} />
        <Item label="Due date" value={invoice.dueAt ? formatDate(invoice.dueAt) : "—"} />
        <Item
          label="Tax"
          value={
            invoice.taxLabel
              ? `${invoice.taxLabel} (${bpsToPercentInput(invoice.taxBps)}%)`
              : `${bpsToPercentInput(invoice.taxBps)}%`
          }
        />
        <Item label="Organization" value={context.organizationName} />
        <div className="md:col-span-2">
          <dt className="text-ink-muted">Payment terms</dt>
          <dd className="mt-1 min-w-0 whitespace-pre-wrap break-words">{invoice.paymentTerms || "—"}</dd>
        </div>
        <div className="md:col-span-2">
          <dt className="text-ink-muted">Bank transfer</dt>
          <dd className="mt-1 min-w-0 whitespace-pre-wrap break-words">
            {bankAccountsDisplayLines(
              resolveInvoiceBankAccounts({
                bankAccountsJson: invoice.bankAccountsJson,
                bankName: invoice.bankName,
                bankAccountName: invoice.bankAccountName,
                bankAccountNumber: invoice.bankAccountNumber,
                bankIban: invoice.bankIban,
                bankSwiftOrBic: invoice.bankSwiftOrBic,
              }),
            ).join("\n") || "—"}
          </dd>
        </div>
        <div className="md:col-span-2">
          <dt className="text-ink-muted">Notes</dt>
          <dd className="mt-1 min-w-0 whitespace-pre-wrap break-words">{invoice.notes || "—"}</dd>
        </div>
      </dl>

      {invoice.lineItems.length === 0 ? (
        <EmptyState title="No line items" description="Add at least one line before issuing this invoice." />
      ) : (
        <Table>
          <THead>
            <tr>
              <Th>Description</Th>
              <Th>Qty</Th>
              <Th>Unit price</Th>
              <Th>Amount</Th>
            </tr>
          </THead>
          <tbody>
            {invoice.lineItems.map((line) => (
              <tr key={line.id} className="border-b border-line last:border-b-0">
                <Td className="max-w-72 min-w-0 break-words">{line.description}</Td>
                <Td className="tabular text-ink-muted">{milliToInput(line.quantityMilli)}</Td>
                <Td className="tabular text-ink-muted">
                  {formatMoney(line.unitPriceCents, invoice.currency)}
                </Td>
                <Td className="tabular">{formatMoney(line.lineCents, invoice.currency)}</Td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}

      <dl className="grid max-w-md gap-2 border border-line bg-paper-raised p-4 text-sm">
        <div className="flex justify-between gap-3">
          <dt className="text-ink-muted">Subtotal</dt>
          <dd className="tabular">{formatMoney(invoice.subtotalCents, invoice.currency)}</dd>
        </div>
        <div className="flex justify-between gap-3">
          <dt className="text-ink-muted">Discount</dt>
          <dd className="tabular">{formatMoney(invoice.discountCents, invoice.currency)}</dd>
        </div>
        <div className="flex justify-between gap-3">
          <dt className="text-ink-muted">
            {invoice.taxLabel?.trim() || `Tax (${bpsToPercentInput(invoice.taxBps)}%)`}
          </dt>
          <dd className="tabular">{formatMoney(invoice.taxCents, invoice.currency)}</dd>
        </div>
        <div className="flex justify-between gap-3 font-medium">
          <dt>Total</dt>
          <dd className="tabular">{formatMoney(invoice.totalCents, invoice.currency)}</dd>
        </div>
        <div className="flex justify-between gap-3">
          <dt className="text-ink-muted">Recorded payments</dt>
          <dd className="tabular">{formatMoney(invoice.paidCents, invoice.currency)}</dd>
        </div>
        <div className="flex justify-between gap-3 font-medium">
          <dt>Outstanding</dt>
          <dd className="tabular">{formatMoney(Math.max(0, invoice.totalCents - invoice.paidCents), invoice.currency)}</dd>
        </div>
      </dl>

      <p className="max-w-2xl text-sm text-ink-muted">
        Tax rates are configured on this invoice. This is not a jurisdictional tax engine. Paid status is
        derived from the payment ledger, not by editing the issued snapshot.
      </p>

      <section className="grid gap-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-serif text-lg">Payment history</h3>
          {canRecord && (invoice.status === "ISSUED" || invoice.status === "PARTIALLY_PAID") ? (
            <Link href={`/payments/new?invoiceId=${encodeURIComponent(invoice.id)}`} className="text-sm text-seal hover:underline">
              Record payment
            </Link>
          ) : null}
        </div>
        {invoice.payments.length === 0 ? (
          <EmptyState
            title="No payments recorded"
            description="Recorded payments against this invoice will appear here. Draft and void invoices cannot be paid."
          />
        ) : (
          <ul className="grid gap-2">
            {invoice.payments.map((payment) => (
              <li key={payment.id} className="flex flex-wrap items-center justify-between gap-3 border border-line bg-paper-raised px-3 py-2">
                <div className="min-w-0">
                  <Link href={`/payments/${payment.id}`} className="font-medium text-seal hover:underline">
                    {payment.number}
                  </Link>
                  <p className="text-xs text-ink-muted">
                    {formatMoney(payment.amountCents, payment.currency)} · {paymentMethodLabel(payment.method)} ·{" "}
                    {formatDate(payment.receivedAt)}
                  </p>
                </div>
                <Badge tone={paymentStatusTone(payment.status)}>{paymentStatusLabel(payment.status)}</Badge>
              </li>
            ))}
          </ul>
        )}
      </section>

      {issuedSnapshot ? (
        <section className="grid gap-2">
          <h3 className="font-serif text-lg">Issued snapshot</h3>
          <p className="text-sm text-ink-muted">
            PDFs render from snapshot v{issuedSnapshot.version}, issued {formatDate(issuedSnapshot.issuedAt)}.
            {invoice.status === "VOID" ? " Voiding keeps this snapshot available." : " Issued totals cannot be edited."}
          </p>
        </section>
      ) : null}

      <section className="grid gap-2">
        <h3 className="font-serif text-lg">Activity</h3>
        {activity.length === 0 ? (
          <EmptyState
            title="No activity yet"
            description="Creates, edits, issues, voids, and PDF downloads appear here."
          />
        ) : (
          <ol className="grid gap-2">
            {activity.map((item) => (
              <li key={item.id} className="border border-line bg-paper-raised px-3 py-2 text-sm">
                <p className="font-medium">{invoiceActivityLabel(item.action)}</p>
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
