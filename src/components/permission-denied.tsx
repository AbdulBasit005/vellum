import Link from "next/link";
import { Alert } from "@/components/ui/alert";

export function PermissionDenied({
  title = "You do not have permission to do that",
  description = "Ask an owner or admin if you need access.",
}: {
  title?: string;
  description?: string;
}) {
  return (
    <div className="grid max-w-lg gap-4">
      <Alert tone="warning" title={title}>
        {description}
      </Alert>
      <Link href="/clients" className="text-sm text-seal underline-offset-2 hover:underline">
        Back to clients
      </Link>
    </div>
  );
}
