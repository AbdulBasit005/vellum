import Link from "next/link";
import { cn } from "@/lib/cn";

const linkClass =
  "inline-flex h-10 shrink-0 items-center rounded-[var(--radius-md)] border border-line bg-paper-raised px-3 text-sm font-medium hover:border-line-strong";

export function invoiceDocumentPreviewHref(invoiceId: string, version?: number) {
  const params = new URLSearchParams();
  if (version) params.set("version", String(version));
  const query = params.toString();
  return query ? `/invoices/${invoiceId}/document?${query}` : `/invoices/${invoiceId}/document`;
}

export function invoicePdfHref(invoiceId: string, version?: number, download = false) {
  const params = new URLSearchParams();
  if (version) params.set("version", String(version));
  if (download) params.set("download", "1");
  const query = params.toString();
  return query ? `/api/invoices/${invoiceId}/pdf?${query}` : `/api/invoices/${invoiceId}/pdf`;
}

export function InvoiceDocumentLinks({
  invoiceId,
  version,
  compact = false,
}: {
  invoiceId: string;
  version?: number;
  compact?: boolean;
}) {
  return (
    <div className={cn("flex flex-wrap items-center gap-2", compact ? "text-sm" : null)}>
      <Link href={invoiceDocumentPreviewHref(invoiceId, version)} className={linkClass}>
        Preview invoice
      </Link>
      <a href={invoicePdfHref(invoiceId, version, true)} className={linkClass}>
        Download PDF
      </a>
    </div>
  );
}
