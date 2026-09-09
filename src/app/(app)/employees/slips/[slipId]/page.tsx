import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PermissionDenied } from "@/components/permission-denied";
import { SalarySlipDocumentLinks } from "@/features/employees/components/salary-slip-links";
import { getSalarySlipForOrg } from "@/features/employees/service";
import { db } from "@/lib/db";
import { formatDate, formatMoney } from "@/lib/format";
import { hasPermission } from "@/lib/permissions";
import { requireOrganization } from "@/server/session";

export const metadata: Metadata = { title: "Salary slip" };

export default async function SalarySlipDetailPage({
  params,
}: {
  params: Promise<{ slipId: string }>;
}) {
  const context = await requireOrganization();
  if (!hasPermission(context.role, "employees:read")) {
    return <PermissionDenied />;
  }

  const { slipId } = await params;
  const slip = await getSalarySlipForOrg(db, {
    organizationId: context.organizationId,
    slipId,
  });
  if (!slip) notFound();

  const employeeHref =
    slip.employee.deletedAt == null
      ? `/employees/${slip.employeeId}`
      : "/employees";

  return (
    <div className="grid gap-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm text-ink-muted">
            <Link href={employeeHref} className="hover:underline">
              {slip.employeeName}
            </Link>
            <span aria-hidden="true"> / </span>
            <span>{slip.number}</span>
          </p>
          <h2 className="mt-1 font-serif text-2xl text-pretty">{slip.number}</h2>
          <p className="mt-1 text-sm text-ink-muted tabular">
            {formatDate(slip.periodStart)} – {formatDate(slip.periodEnd)}
          </p>
        </div>
        <SalarySlipDocumentLinks slipId={slip.id} />
      </div>

      <dl className="grid max-w-2xl gap-3 text-sm sm:grid-cols-2">
        <div>
          <dt className="text-ink-muted">Employee (snapshot)</dt>
          <dd className="mt-0.5 break-words">{slip.employeeName}</dd>
        </div>
        <div>
          <dt className="text-ink-muted">Title</dt>
          <dd className="mt-0.5 break-words">{slip.employeeTitle ?? "—"}</dd>
        </div>
        <div>
          <dt className="text-ink-muted">Basic pay</dt>
          <dd className="mt-0.5 tabular">{formatMoney(slip.basicCents, slip.currency)}</dd>
        </div>
        <div>
          <dt className="text-ink-muted">Allowances</dt>
          <dd className="mt-0.5 tabular">
            {formatMoney(slip.allowancesCents, slip.currency)}
          </dd>
        </div>
        <div>
          <dt className="text-ink-muted">Gross</dt>
          <dd className="mt-0.5 tabular">{formatMoney(slip.grossCents, slip.currency)}</dd>
        </div>
        <div>
          <dt className="text-ink-muted">Deductions</dt>
          <dd className="mt-0.5 tabular">
            {formatMoney(slip.deductionsCents, slip.currency)}
          </dd>
        </div>
        <div>
          <dt className="text-ink-muted">Net pay</dt>
          <dd className="mt-0.5 tabular font-medium">
            {formatMoney(slip.netCents, slip.currency)}
          </dd>
        </div>
        <div>
          <dt className="text-ink-muted">Issued</dt>
          <dd className="mt-0.5 tabular">{formatDate(slip.issuedAt)}</dd>
        </div>
        {slip.notes ? (
          <div className="sm:col-span-2">
            <dt className="text-ink-muted">Notes</dt>
            <dd className="mt-0.5 whitespace-pre-wrap break-words">{slip.notes}</dd>
          </div>
        ) : null}
      </dl>
    </div>
  );
}
