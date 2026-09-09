import { EmptyState } from "@/components/ui/empty-state";
import Link from "next/link";

export default function TemplateNotFound() {
  return (
    <EmptyState
      title="Template not found"
      description="This template is not in your organization, or it no longer exists."
      action={
        <Link href="/templates" className="text-sm text-seal hover:underline">
          Back to templates
        </Link>
      }
    />
  );
}
