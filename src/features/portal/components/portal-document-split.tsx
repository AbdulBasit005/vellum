import type { ReactNode } from "react";
import { PortalActionLink } from "@/features/portal/components/portal-action-link";

function DocumentIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="size-5 shrink-0 text-seal"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
    >
      <path d="M8 4h6l4 4v12a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1Z" />
      <path d="M14 4v4h4" />
      <path d="M9 13h6M9 17h4" strokeLinecap="round" />
    </svg>
  );
}

export function PortalDocumentSplit({
  children,
  pdfTitle,
  pdfSrc,
}: {
  children: ReactNode;
  pdfTitle: string;
  pdfSrc: string;
}) {
  const downloadHref = `${pdfSrc}?download=1`;

  return (
    <div className="flex h-full min-h-0 flex-1 flex-col overflow-y-auto md:flex-row md:overflow-hidden">
      <div className="grid min-w-0 content-start gap-6 px-4 py-6 md:h-full md:w-[min(36rem,44vw)] md:shrink-0 md:overflow-y-auto md:px-6 md:py-8">
        <div className="md:hidden">
          <div className="rounded-[var(--radius-lg)] border border-line bg-paper-raised p-4 shadow-[var(--shadow-ambient)]">
            <div className="flex items-start gap-3">
              <div className="flex size-10 shrink-0 items-center justify-center rounded-[var(--radius-md)] bg-seal-soft">
                <DocumentIcon />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-medium text-ink">Document preview</p>
                <p className="mt-1 text-sm text-ink-muted">
                  Download the PDF to review the full issued document on this device.
                </p>
              </div>
            </div>
            <div className="mt-4">
              <PortalActionLink href={downloadHref} variant="primary" className="w-full sm:w-auto">
                Download PDF
              </PortalActionLink>
            </div>
          </div>
        </div>
        {children}
      </div>
      <aside
        className="relative hidden min-h-0 min-w-0 flex-1 flex-col border-l border-line bg-paper-sunken md:flex"
        aria-label="Document preview"
      >
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-line bg-paper-raised px-4 py-2.5">
          <p className="truncate text-sm font-medium text-ink">{pdfTitle}</p>
          <div className="flex shrink-0 items-center gap-3">
            <a
              href={downloadHref}
              className="text-sm font-medium text-seal underline-offset-2 hover:underline"
            >
              Download
            </a>
            <a
              href={pdfSrc}
              target="_blank"
              rel="noopener noreferrer"
              className="text-sm text-ink-muted underline-offset-2 hover:text-ink hover:underline"
            >
              Open
            </a>
          </div>
        </div>
        <div className="relative min-h-0 flex-1">
          <iframe title={pdfTitle} src={pdfSrc} className="absolute inset-0 size-full border-0 bg-paper-raised" />
        </div>
      </aside>
    </div>
  );
}
