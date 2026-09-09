import type { Metadata } from "next";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { Table, THead, Th, Td } from "@/components/ui/table";
import { PermissionDenied } from "@/components/permission-denied";
import { PaymentFilters } from "@/features/payments/components/payment-filters";
import { PAGE_SIZE, PAYMENT_SORTS, PAYMENT_STATUSES } from "@/features/payments/schema";
import { listPayments } from "@/features/payments/service";
import { paymentMethodLabel, paymentStatusLabel, paymentStatusTone } from "@/features/payments/status";
import { db } from "@/lib/db";
import { formatDate, formatMoney } from "@/lib/format";
import { hasPermission } from "@/lib/permissions";
import { requireOrganization } from "@/server/session";

export const metadata: Metadata = { title: "Payments" };

type SearchParams = Promise<{
  q?: string;
  status?: string;
  sort?: string;
  dir?: string;
  page?: string;
  invoiceId?: string;
  clientId?: string;
}>;

export default async function PaymentsPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const context = await requireOrganization();
  if (!hasPermission(context.role, "payments:read")) {
    return <PermissionDenied />;
  }

  const params = await searchParams;
  const q = params.q?.trim() ?? "";
  const status = PAYMENT_STATUSES.includes(params.status as (typeof PAYMENT_STATUSES)[number])
    ? params.status!
    : "all";
  const sort = PAYMENT_SORTS.includes(params.sort as (typeof PAYMENT_SORTS)[number])
    ? params.sort!
    : "received";
  const dir = params.dir === "asc" ? "asc" : "desc";
  const page = Math.max(1, Number(params.page) || 1);
  const invoiceId = params.invoiceId?.trim() || undefined;
  const clientId = params.clientId?.trim() || undefined;
  const canRecord = hasPermission(context.role, "payments:record");

  const result = await listPayments(db, {
    organizationId: context.organizationId,
    q,
    status: status === "all" ? "all" : (status as (typeof PAYMENT_STATUSES)[number]),
    sort: sort as (typeof PAYMENT_SORTS)[number],
    dir,
    page,
    invoiceId,
    clientId,
  });

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-ink-muted tabular">
          {result.total} {result.total === 1 ? "payment" : "payments"}
        </p>
        {canRecord ? (
          <Link
            href={invoiceId ? `/payments/new?invoiceId=${encodeURIComponent(invoiceId)}` : "/payments/new"}
            className="inline-flex h-10 items-center rounded-[var(--radius-md)] bg-seal px-3 text-sm font-medium text-paper-raised hover:bg-seal-hover"
          >
            Record payment
          </Link>
        ) : null}
      </div>

      <PaymentFilters
        q={q}
        status={status}
        sort={sort}
        dir={dir}
        invoiceId={invoiceId}
        clientId={clientId}
      />

      {result.total === 0 ? (
        <EmptyState
          title={q || status !== "all" || invoiceId || clientId ? "No matching payments" : "No payments recorded"}
          description={
            q || status !== "all" || invoiceId || clientId
              ? "Try a different search, status, or sort."
              : "Record a payment against an issued invoice. The payment ledger is the source of truth for paid and outstanding balances."
          }
          action={
            canRecord && !q && status === "all" && !invoiceId && !clientId ? (
              <Link
                href="/payments/new"
                className="inline-flex h-10 items-center rounded-[var(--radius-md)] bg-seal px-3 text-sm font-medium text-paper-raised hover:bg-seal-hover"
              >
                Record payment
              </Link>
            ) : null
          }
        />
      ) : (
        <>
          <Table>
            <THead>
              <tr>
                <Th>Number</Th>
                <Th>Invoice</Th>
                <Th>Client</Th>
                <Th>Status</Th>
                <Th>Amount</Th>
                <Th>Received</Th>
              </tr>
            </THead>
            <tbody>
              {result.items.map((payment) => (
                <tr key={payment.id} className="border-b border-line last:border-b-0">
                  <Td className="max-w-40 min-w-0">
                    <Link
                      href={`/payments/${payment.id}`}
                      className="block truncate font-medium text-seal hover:underline"
                    >
                      {payment.number}
                    </Link>
                  </Td>
                  <Td className="max-w-40 min-w-0 truncate text-ink-muted">
                    {payment.invoice ? (
                      <Link href={`/invoices/${payment.invoice.id}`} className="text-seal hover:underline">
                        {payment.invoice.number}
                      </Link>
                    ) : (
                      "—"
                    )}
                  </Td>
                  <Td className="max-w-40 min-w-0 truncate text-ink-muted">{payment.client?.name ?? "—"}</Td>
                  <Td>
                    <Badge tone={paymentStatusTone(payment.status)}>{paymentStatusLabel(payment.status)}</Badge>
                  </Td>
                  <Td className="tabular text-ink-muted">
                    {formatMoney(payment.amountCents, payment.currency)}
                    <span className="ml-1 text-xs">{paymentMethodLabel(payment.method)}</span>
                  </Td>
                  <Td className="tabular text-ink-muted">{formatDate(payment.receivedAt)}</Td>
                </tr>
              ))}
            </tbody>
          </Table>
          <Pagination
            page={result.page}
            pageCount={result.pageCount}
            q={q}
            status={status}
            sort={sort}
            dir={dir}
            invoiceId={invoiceId}
            clientId={clientId}
            pageSize={PAGE_SIZE}
            total={result.total}
          />
        </>
      )}
    </div>
  );
}

function Pagination({
  page,
  pageCount,
  q,
  status,
  sort,
  dir,
  invoiceId,
  clientId,
  total,
  pageSize,
}: {
  page: number;
  pageCount: number;
  q: string;
  status: string;
  sort: string;
  dir: string;
  invoiceId?: string;
  clientId?: string;
  total: number;
  pageSize: number;
}) {
  if (pageCount <= 1) return null;
  const href = (next: number) => {
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    if (status !== "all") params.set("status", status);
    if (sort !== "received") params.set("sort", sort);
    if (dir !== "desc") params.set("dir", dir);
    if (invoiceId) params.set("invoiceId", invoiceId);
    if (clientId) params.set("clientId", clientId);
    if (next > 1) params.set("page", String(next));
    const query = params.toString();
    return query ? `/payments?${query}` : "/payments";
  };

  return (
    <nav className="flex items-center justify-between text-sm" aria-label="Pagination">
      <p className="text-ink-muted tabular">
        {Math.min((page - 1) * pageSize + 1, total)}–{Math.min(page * pageSize, total)} of {total}
      </p>
      <div className="flex gap-2">
        {page <= 1 ? (
          <span className="inline-flex h-10 items-center px-2 text-ink-faint">Previous</span>
        ) : (
          <Link href={href(page - 1)} className="inline-flex h-10 items-center px-2 text-seal hover:underline">
            Previous
          </Link>
        )}
        {page >= pageCount ? (
          <span className="inline-flex h-10 items-center px-2 text-ink-faint">Next</span>
        ) : (
          <Link href={href(page + 1)} className="inline-flex h-10 items-center px-2 text-seal hover:underline">
            Next
          </Link>
        )}
      </div>
    </nav>
  );
}
