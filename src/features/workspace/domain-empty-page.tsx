import { EmptyState } from "@/components/ui/empty-state";
import { pageCopy, type AppPath } from "@/app/(app)/page-copy";

export function DomainEmptyPage({ path }: { path: AppPath }) {
  const copy = pageCopy[path];
  return (
    <EmptyState title={copy.emptyTitle} description={copy.emptyDescription} />
  );
}
