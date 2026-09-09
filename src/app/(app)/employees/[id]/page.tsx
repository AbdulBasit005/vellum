import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { Table, THead, Th, Td } from "@/components/ui/table";
import { PermissionDenied } from "@/components/permission-denied";
import {
  getEmployeeDetailForOrg,
  listEmployeeActivity,
} from "@/features/employees/service";
import { presentActivityEvent } from "@/features/activity/present";
import { db } from "@/lib/db";
import { formatDate, formatDateTimeUtc, formatMoney } from "@/lib/format";
import { hasPermission } from "@/lib/permissions";
import { requireOrganization } from "@/server/session";
import { cn } from "@/lib/cn";

export const metadata: Metadata = { title: "Employee" };

const tabs = [
  { id: "overview", label: "Overview" },
  { id: "slips", label: "Salary slips" },
  { id: "activity", label: "Activity" },
] as const;

type Tab = (typeof tabs)[number]["id"];

export default async function EmployeeDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ tab?: string }>;
}) {
  const context = await requireOrganization();
  if (!hasPermission(context.role, "employees:read")) {
    return <PermissionDenied />;
  }

  const { id } = await params;
  const { tab: rawTab } = await searchParams;
  const tab = tabs.some((item) => item.id === rawTab) ? (rawTab as Tab) : "overview";
  const canWrite = hasPermission(context.role, "employees:write");

  const employee = await getEmployeeDetailForOrg(db, {
    organizationId: context.organizationId,
    employeeId: id,
  });
  if (!employee) notFound();

  const activity =
    tab === "activity"
      ? (await listEmployeeActivity(db, {
          organizationId: context.organizationId,
          employeeId: id,
        })).map(presentActivityEvent)
      : [];

  return (
    <div className="grid gap-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm text-ink-muted">
            <Link href="/employees" className="hover:underline">
              Employees
            </Link>
            <span aria-hidden="true"> / </span>
            <span className="break-words">{employee.name}</span>
          </p>
          <h2 className="mt-1 break-words font-serif text-2xl text-pretty">{employee.name}</h2>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <Badge tone={employee.status === "ACTIVE" ? "seal" : "neutral"}>
              {employee.status === "ACTIVE" ? "Active" : "Archived"}
            </Badge>
            {employee.title ? <span className="text-sm text-ink-muted">{employee.title}</span> : null}
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {canWrite && employee.status === "ACTIVE" ? (
            <Link
              href={`/employees/${employee.id}/slips/new`}
              className="inline-flex h-10 shrink-0 items-center rounded-[var(--radius-md)] bg-seal px-3 text-sm font-medium text-paper-raised hover:bg-seal-hover"
            >
              Create salary slip
            </Link>
          ) : null}
          {canWrite ? (
            <Link
              href={`/employees/${employee.id}/edit`}
              className="inline-flex h-10 shrink-0 items-center rounded-[var(--radius-md)] border border-line bg-paper-raised px-3 text-sm font-medium hover:border-line-strong"
            >
              Edit employee
            </Link>
          ) : null}
        </div>
      </div>

      <nav className="flex flex-wrap gap-1 border-b border-line" aria-label="Employee sections">
        {tabs.map((item) => (
          <Link
            key={item.id}
            href={`/employees/${employee.id}?tab=${item.id}`}
            className={cn(
              "border-b-2 px-3 py-2 text-sm font-medium",
              tab === item.id
                ? "border-seal text-ink"
                : "border-transparent text-ink-muted hover:text-ink",
            )}
          >
            {item.label}
          </Link>
        ))}
      </nav>

      {tab === "overview" ? (
        <dl className="grid max-w-2xl gap-3 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-ink-muted">Email</dt>
            <dd className="mt-0.5 break-words">{employee.email ?? "—"}</dd>
          </div>
          <div>
            <dt className="text-ink-muted">Title</dt>
            <dd className="mt-0.5 break-words">{employee.title ?? "—"}</dd>
          </div>
          <div>
            <dt className="text-ink-muted">Start date</dt>
            <dd className="mt-0.5 tabular">
              {employee.startDate ? formatDate(employee.startDate) : "—"}
            </dd>
          </div>
          <div>
            <dt className="text-ink-muted">End date</dt>
            <dd className="mt-0.5 tabular">
              {employee.endDate ? formatDate(employee.endDate) : "—"}
            </dd>
          </div>
          <div>
            <dt className="text-ink-muted">Default basic pay</dt>
            <dd className="mt-0.5 tabular">
              {employee.baseSalaryCents != null
                ? formatMoney(employee.baseSalaryCents, employee.currency ?? "USD")
                : "—"}
            </dd>
          </div>
          <div>
            <dt className="text-ink-muted">Currency</dt>
            <dd className="mt-0.5">{employee.currency ?? "—"}</dd>
          </div>
          <div className="sm:col-span-2">
            <dt className="text-ink-muted">Notes</dt>
            <dd className="mt-0.5 whitespace-pre-wrap break-words">{employee.notes ?? "—"}</dd>
          </div>
        </dl>
      ) : null}

      {tab === "slips" ? (
        employee.salarySlips.length === 0 ? (
          <EmptyState
            title="No salary slips yet"
            description="Generate a slip for a pay period. Issued slips stay frozen."
            action={
              canWrite && employee.status === "ACTIVE" ? (
                <Link
                  href={`/employees/${employee.id}/slips/new`}
                  className="inline-flex h-10 items-center rounded-[var(--radius-md)] bg-seal px-3 text-sm font-medium text-paper-raised hover:bg-seal-hover"
                >
                  Create salary slip
                </Link>
              ) : null
            }
          />
        ) : (
          <Table>
            <THead>
              <tr>
                <Th>Number</Th>
                <Th>Period</Th>
                <Th>Gross</Th>
                <Th>Net</Th>
                <Th>Issued</Th>
              </tr>
            </THead>
            <tbody>
              {employee.salarySlips.map((slip) => (
                <tr key={slip.id} className="border-b border-line last:border-b-0">
                  <Td>
                    <Link
                      href={`/employees/slips/${slip.id}`}
                      className="font-medium hover:underline"
                    >
                      {slip.number}
                    </Link>
                  </Td>
                  <Td className="tabular text-sm text-ink-muted">
                    {formatDate(slip.periodStart)} – {formatDate(slip.periodEnd)}
                  </Td>
                  <Td className="tabular text-sm">
                    {formatMoney(slip.grossCents, slip.currency)}
                  </Td>
                  <Td className="tabular text-sm">{formatMoney(slip.netCents, slip.currency)}</Td>
                  <Td className="tabular text-sm text-ink-muted">{formatDate(slip.issuedAt)}</Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )
      ) : null}

      {tab === "activity" ? (
        activity.length === 0 ? (
          <EmptyState
            title="No activity yet"
            description="Creates, edits, and salary slip events appear here."
          />
        ) : (
          <ul className="grid gap-3">
            {activity.map((item) => (
              <li key={item.id} className="border-b border-line pb-3 last:border-b-0">
                <p className="text-sm">{item.headline}</p>
                <p className="mt-1 text-xs text-ink-muted tabular">
                  {formatDateTimeUtc(item.createdAt)}
                </p>
              </li>
            ))}
          </ul>
        )
      ) : null}
    </div>
  );
}
