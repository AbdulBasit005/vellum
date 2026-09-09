import { EmptyState } from "@/components/ui/empty-state";
import Link from "next/link";

export default function InvoiceNotFound() {
  return (
    <EmptyState
      title="Invoice not found"
      description="This invoice is not in your organization, or it no longer exists."
      action={
        <Link href="/invoices" className="text-sm text-seal hover:underline">
          Back to invoices
        </Link>
      }
    />
  );
}
