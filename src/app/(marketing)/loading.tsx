import { PageSkeleton } from "@/components/ui/page-skeleton";

export default function Loading() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-16">
      <PageSkeleton rows={6} />
    </div>
  );
}
