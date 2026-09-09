import { EmptyState } from "@/components/ui/empty-state";
import Link from "next/link";

export default function ClientNotFound() {
  return (
    <EmptyState
      title="Client not found"
      description="This client is not in your organization, or it no longer exists."
      action={
        <Link href="/clients" className="text-sm text-seal hover:underline">
          Back to clients
        </Link>
      }
    />
  );
}
