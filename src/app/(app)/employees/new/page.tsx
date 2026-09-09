import type { Metadata } from "next";
import { PermissionDenied } from "@/components/permission-denied";
import { CreateEmployeeForm } from "@/features/employees/components/employee-form";
import { db } from "@/lib/db";
import { hasPermission } from "@/lib/permissions";
import { requireOrganization } from "@/server/session";

export const metadata: Metadata = { title: "Create employee" };

export default async function NewEmployeePage() {
  const context = await requireOrganization();
  if (!hasPermission(context.role, "employees:write")) {
    return <PermissionDenied title="You cannot create employees" />;
  }

  const org = await db.organization.findFirst({
    where: { id: context.organizationId },
    select: { defaultCurrency: true },
  });

  return (
    <div className="grid gap-4">
      <p className="text-sm text-ink-muted">
        This employee will belong only to {context.organizationName}.
      </p>
      <CreateEmployeeForm defaultCurrency={org?.defaultCurrency ?? "USD"} />
    </div>
  );
}
