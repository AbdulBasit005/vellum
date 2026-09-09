import type { Metadata } from "next";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { Table, THead, Th, Td } from "@/components/ui/table";
import { PermissionDenied } from "@/components/permission-denied";
import { ContractFilters } from "@/features/contracts/components/contract-filters";
import { PAGE_SIZE, CONTRACT_SORTS, CONTRACT_STATUSES } from "@/features/contracts/schema";
import { listContracts } from "@/features/contracts/service";
import { contractStatusLabel, contractStatusTone } from "@/features/contracts/status";
import { db } from "@/lib/db";
import { formatDate, formatMoney } from "@/lib/format";
import { hasPermission } from "@/lib/permissions";
import { requireOrganization } from "@/server/session";

export const metadata: Metadata = { title: "Contracts" };

type SearchParams = Promise<{
  q?: string;
  status?: string;
  sort?: string;
  dir?: string;
  page?: string;
}>;

export default async function ContractsPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const context = await requireOrganization();
  if (!hasPermission(context.role, "contracts:read")) {
    return <PermissionDenied />;
  }

  const params = await searchParams;
  const q = params.q?.trim() ?? "";
  const status = CONTRACT_STATUSES.includes(params.status as (typeof CONTRACT_STATUSES)[number])
    ? params.status!
    : "all";
  const sort = CONTRACT_SORTS.includes(params.sort as (typeof CONTRACT_SORTS)[number])
    ? params.sort!
    : "updated";
  const dir = params.dir === "asc" ? "asc" : "desc";
  const page = Math.max(1, Number(params.page) || 1);
  const canWrite = hasPermission(context.role, "contracts:write");

  const result = await listContracts(db, {
    organizationId: context.organizationId,
    q,
    status: status === "all" ? "all" : (status as (typeof CONTRACT_STATUSES)[number]),
    sort: sort as (typeof CONTRACT_SORTS)[number],
    dir,
    page,
  });

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-ink-muted tabular">
          {result.total} {result.total === 1 ? "contract" : "contracts"}
        </p>
        {canWrite ? (
          <Link
            href="/contracts/new"
            className="inline-flex h-10 items-center rounded-[var(--radius-md)] bg-seal px-3 text-sm font-medium text-paper-raised hover:bg-seal-hover"
          >
            Create contract
          </Link>
        ) : null}
      </div>

      <ContractFilters q={q} status={status} sort={sort} dir={dir} />

      {result.total === 0 ? (
        <EmptyState
          title={q || status !== "all" ? "No matching contracts" : "No contracts yet"}
          description={
            q || status !== "all"
              ? "Try a different search, status, or sort."
              : "Draft an agreement with a client, or generate one from a published template."
          }
          action={
            canWrite && !q && status === "all" ? (
              <Link
                href="/contracts/new"
                className="inline-flex h-10 items-center rounded-[var(--radius-md)] bg-seal px-3 text-sm font-medium text-paper-raised hover:bg-seal-hover"
              >
                Create contract
              </Link>
            ) : null
          }
        />
      ) : (
        <>
          <Table>
            <THead>
              <tr>
                <Th>Title</Th>
                <Th>Client</Th>
                <Th>Status</Th>
                <Th>Value</Th>
                <Th>Updated</Th>
              </tr>
            </THead>
            <tbody>
              {result.items.map((contract) => (
                <tr key={contract.id} className="border-b border-line last:border-b-0">
                  <Td className="max-w-56 min-w-0">
                    <Link
                      href={`/contracts/${contract.id}`}
                      className="block truncate font-medium text-seal hover:underline"
                    >
                      {contract.title}
                    </Link>
                  </Td>
                  <Td className="max-w-48 min-w-0 truncate text-ink-muted">
                    {contract.client?.name ?? "—"}
                  </Td>
                  <Td>
                    <Badge tone={contractStatusTone(contract.status)}>
                      {contractStatusLabel(contract.status)}
                    </Badge>
                  </Td>
                  <Td className="tabular text-ink-muted">
                    {formatMoney(contract.valueCents, contract.currency)}
                  </Td>
                  <Td className="tabular text-ink-muted">{formatDate(contract.updatedAt)}</Td>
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
  total,
  pageSize,
}: {
  page: number;
  pageCount: number;
  q: string;
  status: string;
  sort: string;
  dir: string;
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
    if (next > 1) params.set("page", String(next));
    const query = params.toString();
    return query ? `/contracts?${query}` : "/contracts";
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
