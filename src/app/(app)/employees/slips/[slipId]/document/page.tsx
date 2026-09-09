import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Alert } from "@/components/ui/alert";
import { PermissionDenied } from "@/components/permission-denied";
import {
  SalarySlipDocumentLinks,
  salarySlipPdfHref,
} from "@/features/employees/components/salary-slip-links";
import { getSalarySlipForPdf } from "@/features/employees/service";
import { db } from "@/lib/db";
import { hasPermission } from "@/lib/permissions";
import { requireOrganization } from "@/server/session";

export const metadata: Metadata = { title: "Salary slip document" };

export default async function SalarySlipDocumentPage({
  params,
}: {
  params: Promise<{ slipId: string }>;
}) {
  const context = await requireOrganization();
  if (!hasPermission(context.role, "employees:read")) {
    return <PermissionDenied title="You cannot view salary slips" />;
  }

  const { slipId } = await params;
  const loaded = await getSalarySlipForPdf(db, {
    organizationId: context.organizationId,
    slipId,
  });
  if (!loaded) notFound();

  const snapshot = loaded.snapshot;

  return (
    <div className="grid min-w-0 gap-4">
      <p className="text-sm text-ink-muted">
        <Link href={`/employees/slips/${slipId}`} className="hover:underline">
          {snapshot.number}
        </Link>
        <span aria-hidden="true"> / </span>
        <span>Document</span>
      </p>
      <Alert tone="info" title="Rendered from the stored salary slip snapshot">
        This slip uses the employee name, title, and amounts captured when it was created. Later
        profile edits do not change it.
      </Alert>
      <SalarySlipDocumentLinks slipId={slipId} />
      <p className="text-sm text-ink-muted md:hidden">
        On phones, download the salary slip PDF instead of using the in-page preview.
      </p>
      <div className="hidden min-w-0 overflow-hidden border border-line bg-paper-sunken md:block">
        <iframe
          title={`${snapshot.number} salary slip preview`}
          src={salarySlipPdfHref(slipId)}
          className="h-[min(80vh,56rem)] w-full bg-paper-sunken"
        />
      </div>
    </div>
  );
}
