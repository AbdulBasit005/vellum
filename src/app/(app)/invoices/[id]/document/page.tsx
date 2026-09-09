import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Alert } from "@/components/ui/alert";
import { PermissionDenied } from "@/components/permission-denied";
import { InvoiceDocumentLinks, invoicePdfHref } from "@/features/invoices/components/invoice-document-links";
import { getInvoiceSnapshotForPdf } from "@/features/invoices/service";
import { db } from "@/lib/db";
import { hasPermission } from "@/lib/permissions";
import { requireOrganization } from "@/server/session";

export const metadata: Metadata = { title: "Invoice document" };

export default async function InvoiceDocumentPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ version?: string }>;
}) {
  const context = await requireOrganization();
  if (!hasPermission(context.role, "invoices:read")) {
    return <PermissionDenied title="You cannot view invoice documents" />;
  }

  const { id } = await params;
  const { version: rawVersion } = await searchParams;
  let version: number | undefined;
  if (rawVersion?.trim()) {
    const parsed = Number.parseInt(rawVersion, 10);
    if (!Number.isInteger(parsed) || parsed < 1) notFound();
    version = parsed;
  }

  const loaded = await getInvoiceSnapshotForPdf(db, {
    organizationId: context.organizationId,
    invoiceId: id,
    version,
  });
  if (!loaded) notFound();

  const snapshot = loaded.snapshot;
  const pdfSrc = invoicePdfHref(id, snapshot.version);

  return (
    <div className="grid min-w-0 gap-4">
      <p className="text-sm text-ink-muted">
        <Link href={`/invoices/${id}`} className="hover:underline">
          {snapshot.number}
        </Link>
        <span aria-hidden="true"> / </span>
        <span>Document v{snapshot.version}</span>
      </p>
      <Alert tone="info" title={`Rendered from invoice snapshot ${snapshot.version}`}>
        This PDF is generated from the stored issued snapshot. Later client or draft edits do not change
        it.
      </Alert>
      <InvoiceDocumentLinks invoiceId={id} version={snapshot.version} />
      <p className="text-sm text-ink-muted md:hidden">On phones, download the PDF instead of using the in-page preview.</p>
      <div className="hidden min-w-0 overflow-hidden border border-line bg-paper-sunken md:block">
        <iframe
          title={`${snapshot.number} PDF preview`}
          src={pdfSrc}
          className="h-[min(80vh,56rem)] w-full bg-paper-sunken"
        />
      </div>
    </div>
  );
}
