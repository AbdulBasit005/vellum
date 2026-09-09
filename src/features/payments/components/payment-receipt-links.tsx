import Link from "next/link";
import { cn } from "@/lib/cn";

const linkClass =
  "inline-flex h-10 shrink-0 items-center rounded-[var(--radius-md)] border border-line bg-paper-raised px-3 text-sm font-medium hover:border-line-strong";

export function paymentReceiptPreviewHref(paymentId: string) {
  return `/payments/${paymentId}/receipt`;
}

export function paymentReceiptHref(paymentId: string, download = false) {
  return download ? `/api/payments/${paymentId}/receipt?download=1` : `/api/payments/${paymentId}/receipt`;
}

export function PaymentReceiptLinks({
  paymentId,
  compact = false,
}: {
  paymentId: string;
  compact?: boolean;
}) {
  return (
    <div className={cn("flex flex-wrap items-center gap-2", compact ? "text-sm" : null)}>
      <Link href={paymentReceiptPreviewHref(paymentId)} className={linkClass}>
        Preview receipt
      </Link>
      <a href={paymentReceiptHref(paymentId, true)} className={linkClass}>
        Download receipt
      </a>
    </div>
  );
}
