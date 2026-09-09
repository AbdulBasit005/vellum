import { EmptyState } from "@/components/ui/empty-state";
import Link from "next/link";

export default function ContractNotFound() {
  return (
    <EmptyState
      title="Contract not found"
      description="This contract is not in your organization, or it no longer exists."
      action={
        <Link href="/contracts" className="text-sm text-seal hover:underline">
          Back to contracts
        </Link>
      }
    />
  );
}
