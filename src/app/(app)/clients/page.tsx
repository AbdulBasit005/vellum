import type { Metadata } from "next";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { Table, THead, Th, Td } from "@/components/ui/table";
import { PermissionDenied } from "@/components/permission-denied";
import { ClientFilters } from "@/features/clients/components/client-filters";
import { listClients } from "@/features/clients/service";
import { PAGE_SIZE } from "@/features/clients/schema";
import { db } from "@/lib/db";
import { formatDate } from "@/lib/format";
import { hasPermission } from "@/lib/permissions";
import { requireOrganization } from "@/server/session";

export const metadata: Metadata = { title: "Clients" };

type SearchParams = Promise<{
  q?: string;
  status?: string;
  page?: string;
}>;

export default async function ClientsPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const context = await requireOrganization();
  if (!hasPermission(context.role, "clients:read")) {
    return <PermissionDenied />;
  }

  const params = await searchParams;
  const q = params.q?.trim() ?? "";
  const status = params.status === "ACTIVE" || params.status === "ARCHIVED" ? params.status : "all";
  const page = Math.max(1, Number(params.page) || 1);
  const canWrite = hasPermission(context.role, "clients:write");

  const result = await listClients(db, {
    organizationId: context.organizationId,
    q,
    status,
    page,
  });

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-ink-muted tabular">
          {result.total} {result.total === 1 ? "client" : "clients"}
        </p>
        {canWrite ? (
          <Link
            href="/clients/new"
            className="inline-flex h-10 items-center rounded-[var(--radius-md)] bg-seal px-3 text-sm font-medium text-paper-raised hover:bg-seal-hover"
          >
            Create client
          </Link>
        ) : null}
      </div>

      <ClientFilters q={q} status={status} />

      {result.total === 0 ? (
        <EmptyState
          title={q || status !== "all" ? "No matching clients" : "No clients yet"}
          description={
            q || status !== "all"
              ? "Try a different search or status."
              : "Add the people and companies you contract with."
          }
          action={
            canWrite && !q && status === "all" ? (
              <Link
                href="/clients/new"
                className="inline-flex h-10 items-center rounded-[var(--radius-md)] bg-seal px-3 text-sm font-medium text-paper-raised hover:bg-seal-hover"
              >
                Create client
              </Link>
            ) : null
          }
        />
      ) : (
        <>
          <Table>
            <THead>
              <tr>
                <Th>Name</Th>
                <Th>Company</Th>
                <Th>Email</Th>
                <Th>Status</Th>
                <Th>Updated</Th>
              </tr>
            </THead>
            <tbody>
              {result.items.map((client) => (
                <tr key={client.id} className="border-b border-line last:border-b-0">
                  <Td className="max-w-56 min-w-0">
                    <Link
                      href={`/clients/${client.id}`}
                      className="block truncate font-medium text-seal hover:underline"
                    >
                      {client.name}
                    </Link>
                  </Td>
                  <Td className="max-w-48 min-w-0 truncate text-ink-muted">{client.company ?? "—"}</Td>
                  <Td className="max-w-56 min-w-0 truncate text-ink-muted">{client.email ?? "—"}</Td>
                  <Td>
                    <Badge tone={client.status === "ACTIVE" ? "seal" : "neutral"}>
                      {client.status === "ACTIVE" ? "Active" : "Archived"}
                    </Badge>
                  </Td>
                  <Td className="tabular text-ink-muted">{formatDate(client.updatedAt)}</Td>
                </tr>
              ))}
            </tbody>
          </Table>
          <Pagination
            page={result.page}
            pageCount={result.pageCount}
            q={q}
            status={status}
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
  total,
  pageSize,
}: {
  page: number;
  pageCount: number;
  q: string;
  status: string;
  total: number;
  pageSize: number;
}) {
  if (pageCount <= 1) return null;
  const href = (next: number) => {
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    if (status !== "all") params.set("status", status);
    if (next > 1) params.set("page", String(next));
    const query = params.toString();
    return query ? `/clients?${query}` : "/clients";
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
