import Link from "next/link";

export function salarySlipDocumentHref(slipId: string) {
  return `/employees/slips/${slipId}/document`;
}

export function salarySlipPdfHref(slipId: string, download = false) {
  const base = `/api/employees/slips/${slipId}`;
  return download ? `${base}?download=1` : base;
}

export function SalarySlipDocumentLinks({ slipId }: { slipId: string }) {
  return (
    <div className="flex flex-wrap gap-2">
      <Link
        href={salarySlipDocumentHref(slipId)}
        className="inline-flex h-10 items-center rounded-[var(--radius-md)] border border-line bg-paper-raised px-3 text-sm font-medium hover:border-line-strong"
      >
        Preview slip
      </Link>
      <a
        href={salarySlipPdfHref(slipId, true)}
        className="inline-flex h-10 items-center rounded-[var(--radius-md)] bg-seal px-3 text-sm font-medium text-paper-raised hover:bg-seal-hover"
      >
        Download PDF
      </a>
    </div>
  );
}
