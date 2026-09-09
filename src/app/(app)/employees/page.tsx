import type { Metadata } from "next";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { Table, THead, Th, Td } from "@/components/ui/table";
import { PermissionDenied } from "@/components/permission-denied";
import { EmployeeFilters } from "@/features/employees/components/employee-filters";
import { PAGE_SIZE } from "@/features/employees/schema";
import { listEmployees } from "@/features/employees/service";
import { db } from "@/lib/db";
import { formatDate, formatMoney } from "@/lib/format";
import { hasPermission } from "@/lib/permissions";
import { requireOrganization } from "@/server/session";

export const metadata: Metadata = { title: "Employees" };

type SearchParams = Promise<{
  q?: string;
  status?: string;
  page?: string;
}>;

export default async function EmployeesPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const context = await requireOrganization();
  if (!hasPermission(context.role, "employees:read")) {
    return <PermissionDenied />;
  }

  const params = await searchParams;
  const q = params.q?.trim() ?? "";
  const status = params.status === "ACTIVE" || params.status === "ARCHIVED" ? params.status : "all";
  const page = Math.max(1, Number(params.page) || 1);
  const canWrite = hasPermission(context.role, "employees:write");

  const result = await listEmployees(db, {
    organizationId: context.organizationId,
    q,
    status,
    page,
  });

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-ink-muted tabular">
          {result.total} {result.total === 1 ? "employee" : "employees"}
        </p>
        {canWrite ? (
          <Link
            href="/employees/new"
            className="inline-flex h-10 items-center rounded-[var(--radius-md)] bg-seal px-3 text-sm font-medium text-paper-raised hover:bg-seal-hover"
          >
            Create employee
          </Link>
        ) : null}
      </div>

      <EmployeeFilters q={q} status={status} />

      {result.total === 0 ? (
        <EmptyState
          title={q || status !== "all" ? "No matching employees" : "No employees yet"}
          description={
            q || status !== "all"
              ? "Try a different search or status."
              : "Keep employment records and salary slips in one organization."
          }
          action={
            canWrite && !q && status === "all" ? (
              <Link
                href="/employees/new"
                className="inline-flex h-10 items-center rounded-[var(--radius-md)] bg-seal px-3 text-sm font-medium text-paper-raised hover:bg-seal-hover"
              >
                Create employee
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
                <Th>Title</Th>
                <Th>Status</Th>
                <Th>Default pay</Th>
                <Th>Slips</Th>
                <Th>Updated</Th>
              </tr>
            </THead>
            <tbody>
              {result.items.map((employee) => (
                <tr key={employee.id} className="border-b border-line last:border-b-0">
                  <Td className="max-w-56 min-w-0">
                    <Link
                      href={`/employees/${employee.id}`}
                      className="font-medium text-ink hover:underline"
                    >
                      <span className="break-words">{employee.name}</span>
                    </Link>
                    {employee.email ? (
                      <p className="truncate text-xs text-ink-muted">{employee.email}</p>
                    ) : null}
                  </Td>
                  <Td className="text-sm text-ink-muted">{employee.title ?? "—"}</Td>
                  <Td>
                    <Badge tone={employee.status === "ACTIVE" ? "seal" : "neutral"}>
                      {employee.status === "ACTIVE" ? "Active" : "Archived"}
                    </Badge>
                  </Td>
                  <Td className="tabular text-sm">
                    {employee.baseSalaryCents != null
                      ? formatMoney(
                          employee.baseSalaryCents,
                          employee.currency ?? "USD",
                        )
                      : "—"}
                  </Td>
                  <Td className="tabular text-sm">{employee._count.salarySlips}</Td>
                  <Td className="tabular text-sm text-ink-muted">
                    {formatDate(employee.updatedAt)}
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
          {result.pageCount > 1 ? (
            <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
              <p className="text-ink-muted tabular">
                Page {result.page} of {result.pageCount} · {PAGE_SIZE} per page
              </p>
              <div className="flex gap-2">
                {page > 1 ? (
                  <Link
                    href={`/employees?${new URLSearchParams({
                      ...(q ? { q } : {}),
                      ...(status !== "all" ? { status } : {}),
                      page: String(page - 1),
                    }).toString()}`}
                    className="rounded-[var(--radius-md)] border border-line px-3 py-1.5 hover:border-line-strong"
                  >
                    Previous
                  </Link>
                ) : null}
                {page < result.pageCount ? (
                  <Link
                    href={`/employees?${new URLSearchParams({
                      ...(q ? { q } : {}),
                      ...(status !== "all" ? { status } : {}),
                      page: String(page + 1),
                    }).toString()}`}
                    className="rounded-[var(--radius-md)] border border-line px-3 py-1.5 hover:border-line-strong"
                  >
                    Next
                  </Link>
                ) : null}
              </div>
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}
