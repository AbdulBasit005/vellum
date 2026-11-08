import { EmptyState } from "@/components/ui/empty-state";
import Link from "next/link";

export default function QuotationNotFound() {
  return (
    <EmptyState
      title="Quotation not found"
      description="This quotation is not in your organization, or it no longer exists."
      action={
        <Link href="/quotations" className="text-sm text-seal hover:underline">
          Back to quotations
        </Link>
      }
    />
  );
}
