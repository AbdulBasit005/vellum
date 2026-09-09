import { EmptyState } from "@/components/ui/empty-state";
import Link from "next/link";

export default function PaymentNotFound() {
  return (
    <EmptyState
      title="Payment not found"
      description="This payment is not in your organization, or it no longer exists."
      action={
        <Link href="/payments" className="text-sm text-seal hover:underline">
          Back to payments
        </Link>
      }
    />
  );
}
