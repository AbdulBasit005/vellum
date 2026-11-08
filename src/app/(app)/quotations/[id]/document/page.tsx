import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Alert } from "@/components/ui/alert";
import { PermissionDenied } from "@/components/permission-denied";
import {
  QuotationDocumentLinks,
  quotationPdfHref,
} from "@/features/quotations/components/quotation-document-links";
import { getQuotationForPdf } from "@/features/quotations/service";
import { db } from "@/lib/db";
import { hasPermission } from "@/lib/permissions";
import { requireOrganization } from "@/server/session";

export const metadata: Metadata = { title: "Quotation document" };

export default async function QuotationDocumentPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const context = await requireOrganization();
  if (!hasPermission(context.role, "quotations:read")) {
    return <PermissionDenied title="You cannot view quotation documents" />;
  }

  const { id } = await params;
  const loaded = await getQuotationForPdf(db, {
    organizationId: context.organizationId,
    organizationName: context.organizationName,
    quotationId: id,
  });
  if (!loaded) notFound();

  const model = loaded.model;
  const pdfSrc = quotationPdfHref(id);

  return (
    <div className="grid min-w-0 gap-4">
      <p className="text-sm text-ink-muted">
        <Link href={`/quotations/${id}`} className="hover:underline">
          {model.number}
        </Link>
        <span aria-hidden="true"> / </span>
        <span>Document</span>
      </p>
      <Alert
        tone="info"
        title={
          model.issuedAt
            ? "Rendered from issued quotation details"
            : "Draft preview"
        }
      >
        {model.issuedAt
          ? "This PDF uses client and organization details frozen when the quotation was issued."
          : "Draft PDFs use the current quotation fields. Issue the quotation to freeze a snapshot."}
      </Alert>
      <QuotationDocumentLinks quotationId={id} />
      <p className="text-sm text-ink-muted md:hidden">
        On phones, download the PDF instead of using the in-page preview.
      </p>
      <div className="hidden min-w-0 overflow-hidden border border-line bg-paper-sunken md:block">
        <iframe
          title={`${model.number} PDF preview`}
          src={pdfSrc}
          className="h-[min(80vh,56rem)] w-full bg-paper-sunken"
        />
      </div>
    </div>
  );
}
