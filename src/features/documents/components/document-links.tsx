import Link from "next/link";
import { cn } from "@/lib/cn";

const linkClass =
  "inline-flex h-10 shrink-0 items-center rounded-[var(--radius-md)] border border-line bg-paper-raised px-3 text-sm font-medium hover:border-line-strong";

export function contractDocumentPreviewHref(contractId: string, version?: number) {
  const params = new URLSearchParams();
  if (version) params.set("version", String(version));
  const query = params.toString();
  return query ? `/contracts/${contractId}/document?${query}` : `/contracts/${contractId}/document`;
}

export function contractPdfHref(contractId: string, version?: number, download = false) {
  const params = new URLSearchParams();
  if (version) params.set("version", String(version));
  if (download) params.set("download", "1");
  const query = params.toString();
  return query ? `/api/contracts/${contractId}/pdf?${query}` : `/api/contracts/${contractId}/pdf`;
}

export function signedContractPdfHref(contractId: string, download = false) {
  return download
    ? `/api/contracts/${contractId}/signed-pdf?download=1`
    : `/api/contracts/${contractId}/signed-pdf`;
}

export function ContractDocumentLinks({
  contractId,
  version,
  compact = false,
  signed = false,
}: {
  contractId: string;
  version?: number;
  compact?: boolean;
  signed?: boolean;
}) {
  return (
    <div className={cn("flex flex-wrap items-center gap-2", compact ? "text-sm" : null)}>
      <Link href={contractDocumentPreviewHref(contractId, version)} className={linkClass}>
        Preview document
      </Link>
      <a href={contractPdfHref(contractId, version, true)} className={linkClass}>
        Download PDF
      </a>
      {signed ? (
        <a href={signedContractPdfHref(contractId, true)} className={linkClass}>
          Download signed PDF
        </a>
      ) : null}
    </div>
  );
}
