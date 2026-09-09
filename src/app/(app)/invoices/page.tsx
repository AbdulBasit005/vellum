import type { Metadata } from "next";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { Table, THead, Th, Td } from "@/components/ui/table";
import { PermissionDenied } from "@/components/permission-denied";
import { InvoiceFilters } from "@/features/invoices/components/invoice-filters";
import { PAGE_SIZE, INVOICE_SORTS, INVOICE_STATUSES } from "@/features/invoices/schema";
import { listInvoices } from "@/features/invoices/service";
import { invoiceStatusLabel, invoiceStatusTone } from "@/features/invoices/status";
import { db } from "@/lib/db";
import { formatDate, formatMoney } from "@/lib/format";
import { hasPermission } from "@/lib/permissions";
import { requireOrganization } from "@/server/session";

export const metadata: Metadata = { title: "Invoices" };

type SearchParams = Promise<{
  q?: string;
  status?: string;
  sort?: string;
  dir?: string;
  page?: string;
  clientId?: string;
}>;

export default async function InvoicesPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const context = await requireOrganization();
  if (!hasPermission(context.role, "invoices:read")) {
    return <PermissionDenied />;
  }

  const params = await searchParams;
  const q = params.q?.trim() ?? "";
  const status = INVOICE_STATUSES.includes(params.status as (typeof INVOICE_STATUSES)[number])
    ? params.status!
    : "all";
  const sort = INVOICE_SORTS.includes(params.sort as (typeof INVOICE_SORTS)[number])
    ? params.sort!
    : "updated";
  const dir = params.dir === "asc" ? "asc" : "desc";
  const page = Math.max(1, Number(params.page) || 1);
  const clientId = params.clientId?.trim() || undefined;
  const canWrite = hasPermission(context.role, "invoices:write");

  const result = await listInvoices(db, {
    organizationId: context.organizationId,
    q,
    status: status === "all" ? "all" : (status as (typeof INVOICE_STATUSES)[number]),
    sort: sort as (typeof INVOICE_SORTS)[number],
    dir,
    page,
    clientId,
  });

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-ink-muted tabular">
          {result.total} {result.total === 1 ? "invoice" : "invoices"}
        </p>
        {canWrite ? (
          <Link
            href={clientId ? `/invoices/new?clientId=${encodeURIComponent(clientId)}` : "/invoices/new"}
            className="inline-flex h-10 items-center rounded-[var(--radius-md)] bg-seal px-3 text-sm font-medium text-paper-raised hover:bg-seal-hover"
          >
            Create invoice
          </Link>
        ) : null}
      </div>

      <InvoiceFilters q={q} status={status} sort={sort} dir={dir} clientId={clientId} />

      {result.total === 0 ? (
        <EmptyState
          title={q || status !== "all" || clientId ? "No matching invoices" : "No invoices yet"}
          description={
            q || status !== "all" || clientId
              ? "Try a different search, status, or sort."
              : "Create an invoice when a contract is ready to bill. Issued invoices become an immutable snapshot."
          }
          action={
            canWrite && !q && status === "all" && !clientId ? (
              <Link
                href="/invoices/new"
                className="inline-flex h-10 items-center rounded-[var(--radius-md)] bg-seal px-3 text-sm font-medium text-paper-raised hover:bg-seal-hover"
              >
                Create invoice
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
                <Th>Client</Th>
                <Th>Status</Th>
                <Th>Total</Th>
                <Th>Balance</Th>
                <Th>Due</Th>
              </tr>
            </THead>
            <tbody>
              {result.items.map((invoice) => (
                <tr key={invoice.id} className="border-b border-line last:border-b-0">
                  <Td className="max-w-40 min-w-0">
                    <Link
                      href={`/invoices/${invoice.id}`}
                      className="block truncate font-medium text-seal hover:underline"
                    >
                      {invoice.number}
                    </Link>
                  </Td>
                  <Td className="max-w-48 min-w-0 truncate text-ink-muted">
                    {invoice.client?.name ?? "—"}
                  </Td>
                  <Td>
                    <Badge tone={invoiceStatusTone(invoice.displayStatus)}>
                      {invoiceStatusLabel(invoice.displayStatus)}
                    </Badge>
                  </Td>
                  <Td className="tabular text-ink-muted">
                    {formatMoney(invoice.totalCents, invoice.currency)}
                  </Td>
                  <Td className="tabular text-ink-muted">
                    {formatMoney(invoice.balanceCents, invoice.currency)}
                  </Td>
                  <Td className="tabular text-ink-muted">
                    {invoice.dueAt ? formatDate(invoice.dueAt) : "—"}
                  </Td>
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
  clientId?: string;
  total: number;
  pageSize: number;
}) {
  if (pageCount <= 1) return null;
  const href = (next: number) => {
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    if (status !== "all") params.set("status", status);
    if (sort !== "updated") params.set("sort", sort);
    if (dir !== "desc") params.set("dir", dir);
    if (clientId) params.set("clientId", clientId);
    if (next > 1) params.set("page", String(next));
    const query = params.toString();
    return query ? `/invoices?${query}` : "/invoices";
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
