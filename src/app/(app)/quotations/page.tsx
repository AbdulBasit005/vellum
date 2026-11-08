import type { Metadata } from "next";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { Table, THead, Th, Td } from "@/components/ui/table";
import { PermissionDenied } from "@/components/permission-denied";
import { QuotationFilters } from "@/features/quotations/components/quotation-filters";
import { PAGE_SIZE, QUOTATION_SORTS, QUOTATION_STATUSES } from "@/features/quotations/schema";
import { listQuotations } from "@/features/quotations/service";
import { quotationStatusLabel, quotationStatusTone } from "@/features/quotations/status";
import { db } from "@/lib/db";
import { formatDate, formatMoney } from "@/lib/format";
import { hasPermission } from "@/lib/permissions";
import { requireOrganization } from "@/server/session";

export const metadata: Metadata = { title: "Quotations" };

type SearchParams = Promise<{
  q?: string;
  status?: string;
  sort?: string;
  dir?: string;
  page?: string;
  clientId?: string;
}>;

export default async function QuotationsPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const context = await requireOrganization();
  if (!hasPermission(context.role, "quotations:read")) {
    return <PermissionDenied />;
  }

  const params = await searchParams;
  const q = params.q?.trim() ?? "";
  const status = QUOTATION_STATUSES.includes(params.status as (typeof QUOTATION_STATUSES)[number])
    ? params.status!
    : "all";
  const sort = QUOTATION_SORTS.includes(params.sort as (typeof QUOTATION_SORTS)[number])
    ? params.sort!
    : "updated";
  const dir = params.dir === "asc" ? "asc" : "desc";
  const page = Math.max(1, Number(params.page) || 1);
  const clientId = params.clientId?.trim() || undefined;
  const canWrite = hasPermission(context.role, "quotations:write");

  const result = await listQuotations(db, {
    organizationId: context.organizationId,
    q,
    status: status === "all" ? "all" : (status as (typeof QUOTATION_STATUSES)[number]),
    sort: sort as (typeof QUOTATION_SORTS)[number],
    dir,
    page,
    clientId,
  });

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-ink-muted tabular">
          {result.total} {result.total === 1 ? "quotation" : "quotations"}
        </p>
        {canWrite ? (
          <Link
            href={clientId ? `/quotations/new?clientId=${encodeURIComponent(clientId)}` : "/quotations/new"}
            className="inline-flex h-10 items-center rounded-[var(--radius-md)] bg-seal px-3 text-sm font-medium text-paper-raised hover:bg-seal-hover"
          >
            Create Quotation
          </Link>
        ) : null}
      </div>

      <QuotationFilters q={q} status={status} sort={sort} dir={dir} clientId={clientId} />

      {result.total === 0 ? (
        <EmptyState
          title={q || status !== "all" || clientId ? "No matching quotations" : "No quotations yet"}
          description={
            q || status !== "all" || clientId
              ? "Try a different search, status, or sort."
              : "Create a quotation with packages, services, and terms. Issuing freezes client and organization details."
          }
          action={
            canWrite && !q && status === "all" && !clientId ? (
              <Link
                href="/quotations/new"
                className="inline-flex h-10 items-center rounded-[var(--radius-md)] bg-seal px-3 text-sm font-medium text-paper-raised hover:bg-seal-hover"
              >
                Create Quotation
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
                <Th>Title</Th>
                <Th>Client</Th>
                <Th>Status</Th>
                <Th>Total</Th>
                <Th>Valid until</Th>
              </tr>
            </THead>
            <tbody>
              {result.items.map((quotation) => (
                <tr key={quotation.id} className="border-b border-line last:border-b-0">
                  <Td className="max-w-40 min-w-0">
                    <Link
                      href={`/quotations/${quotation.id}`}
                      className="block truncate font-medium text-seal hover:underline"
                    >
                      {quotation.number}
                    </Link>
                  </Td>
                  <Td className="max-w-48 min-w-0 truncate text-ink-muted">{quotation.title}</Td>
                  <Td className="max-w-48 min-w-0 truncate text-ink-muted">
                    {quotation.client?.name ?? "—"}
                  </Td>
                  <Td>
                    <Badge tone={quotationStatusTone(quotation.status)}>
                      {quotationStatusLabel(quotation.status)}
                    </Badge>
                  </Td>
                  <Td className="tabular text-ink-muted">
                    {formatMoney(quotation.totalCents, quotation.currency)}
                  </Td>
                  <Td className="tabular text-ink-muted">
                    {quotation.validUntil ? formatDate(quotation.validUntil) : "—"}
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
    return query ? `/quotations?${query}` : "/quotations";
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
