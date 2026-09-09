import type { Metadata } from "next";
import Link from "next/link";
import { EmptyState } from "@/components/ui/empty-state";
import { PermissionDenied } from "@/components/permission-denied";
import { RecordPaymentForm } from "@/features/payments/components/payment-form";
import { listPayableInvoicesForSelect } from "@/features/payments/service";
import { hasPermission } from "@/lib/permissions";
import { requireOrganization } from "@/server/session";
import { db } from "@/lib/db";

export const metadata: Metadata = { title: "Record payment" };

type SearchParams = Promise<{ invoiceId?: string }>;

export default async function NewPaymentPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const context = await requireOrganization();
  if (!hasPermission(context.role, "payments:record")) {
    return <PermissionDenied title="You cannot record payments" />;
  }

  const params = await searchParams;
  const invoices = await listPayableInvoicesForSelect(db, {
    organizationId: context.organizationId,
  });

  if (invoices.length === 0) {
    return (
      <EmptyState
        title="Issue an invoice first"
        description="Payments can only be recorded against issued invoices that still have a balance."
        action={
          hasPermission(context.role, "invoices:write") ? (
            <Link
              href="/invoices"
              className="inline-flex h-10 items-center rounded-[var(--radius-md)] bg-seal px-3 text-sm font-medium text-paper-raised hover:bg-seal-hover"
            >
              View invoices
            </Link>
          ) : null
        }
      />
    );
  }

  const requested = params.invoiceId?.trim();
  const defaultInvoiceId = invoices.some((invoice) => invoice.id === requested) ? requested : undefined;

  return (
    <div className="grid min-w-0 gap-4">
      <RecordPaymentForm invoices={invoices} defaultInvoiceId={defaultInvoiceId} />
    </div>
  );
}
