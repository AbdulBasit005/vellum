import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PermissionDenied } from "@/components/permission-denied";
import { CreateSalarySlipForm } from "@/features/employees/components/salary-slip-form";
import { getEmployeeForOrg } from "@/features/employees/service";
import { db } from "@/lib/db";
import { hasPermission } from "@/lib/permissions";
import { requireOrganization } from "@/server/session";

export const metadata: Metadata = { title: "Create salary slip" };

export default async function NewSalarySlipPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const context = await requireOrganization();
  if (!hasPermission(context.role, "employees:write")) {
    return <PermissionDenied title="You cannot create salary slips" />;
  }

  const { id } = await params;
  const [employee, org] = await Promise.all([
    getEmployeeForOrg(db, {
      organizationId: context.organizationId,
      employeeId: id,
    }),
    db.organization.findFirst({
      where: { id: context.organizationId },
      select: { defaultCurrency: true },
    }),
  ]);
  if (!employee || employee.status !== "ACTIVE") notFound();

  return (
    <div className="grid gap-4">
      <p className="text-sm text-ink-muted">
        <Link href={`/employees/${employee.id}`} className="hover:underline">
          {employee.name}
        </Link>
        <span aria-hidden="true"> / </span>
        <span>New salary slip</span>
      </p>
      <CreateSalarySlipForm
        employeeId={employee.id}
        defaultCurrency={employee.currency ?? org?.defaultCurrency ?? "USD"}
        defaultBasicCents={employee.baseSalaryCents}
        cancelHref={`/employees/${employee.id}?tab=slips`}
      />
    </div>
  );
}
