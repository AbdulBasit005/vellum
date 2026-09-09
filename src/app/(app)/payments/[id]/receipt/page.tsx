import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Alert } from "@/components/ui/alert";
import { PermissionDenied } from "@/components/permission-denied";
import { PaymentReceiptLinks, paymentReceiptHref } from "@/features/payments/components/payment-receipt-links";
import { getPaymentReceiptForPdf } from "@/features/payments/service";
import { db } from "@/lib/db";
import { hasPermission } from "@/lib/permissions";
import { requireOrganization } from "@/server/session";

export const metadata: Metadata = { title: "Payment receipt" };

export default async function PaymentReceiptPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const context = await requireOrganization();
  if (!hasPermission(context.role, "payments:read")) {
    return <PermissionDenied title="You cannot view payment receipts" />;
  }

  const { id } = await params;
  const loaded = await getPaymentReceiptForPdf(db, {
    organizationId: context.organizationId,
    paymentId: id,
  });
  if (!loaded) notFound();

  const snapshot = loaded.snapshot;

  return (
    <div className="grid min-w-0 gap-4">
      <p className="text-sm text-ink-muted">
        <Link href={`/payments/${id}`} className="hover:underline">
          {snapshot.number}
        </Link>
        <span aria-hidden="true"> / </span>
        <span>Receipt</span>
      </p>
      <Alert tone="info" title="Rendered from the stored payment snapshot">
        This receipt uses the client, invoice, and amount captured when the payment was recorded. Later
        invoice edits do not change it.
      </Alert>
      <PaymentReceiptLinks paymentId={id} />
      <p className="text-sm text-ink-muted md:hidden">On phones, download the receipt PDF instead of using the in-page preview.</p>
      <div className="hidden min-w-0 overflow-hidden border border-line bg-paper-sunken md:block">
        <iframe
          title={`${snapshot.number} receipt preview`}
          src={paymentReceiptHref(id)}
          className="h-[min(80vh,56rem)] w-full bg-paper-sunken"
        />
      </div>
    </div>
  );
}
