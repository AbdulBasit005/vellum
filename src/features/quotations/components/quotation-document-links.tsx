import Link from "next/link";
import { cn } from "@/lib/cn";

const linkClass =
  "inline-flex h-10 shrink-0 items-center rounded-[var(--radius-md)] border border-line bg-paper-raised px-3 text-sm font-medium hover:border-line-strong";

export function quotationDocumentPreviewHref(quotationId: string) {
  return `/quotations/${quotationId}/document`;
}

export function quotationPdfHref(quotationId: string, download = false) {
  const params = new URLSearchParams();
  if (download) params.set("download", "1");
  const query = params.toString();
  return query ? `/api/quotations/${quotationId}/pdf?${query}` : `/api/quotations/${quotationId}/pdf`;
}

export function QuotationDocumentLinks({
  quotationId,
  compact = false,
}: {
  quotationId: string;
  compact?: boolean;
}) {
  return (
    <div className={cn("flex flex-wrap items-center gap-2", compact ? "text-sm" : null)}>
      <Link href={quotationDocumentPreviewHref(quotationId)} className={linkClass}>
        Preview quotation
      </Link>
      <a href={quotationPdfHref(quotationId, true)} className={linkClass}>
        Download PDF
      </a>
    </div>
  );
}
