import type { ReactNode } from "react";

type EmptyStateProps = {
  title: string;
  description: string;
  action?: ReactNode;
};

export function EmptyState({ title, description, action }: EmptyStateProps) {
  return (
    <div className="flex min-h-56 flex-col items-start justify-center border border-dashed border-line bg-paper-raised px-5 py-8">
      <h2 className="font-serif text-xl text-ink">{title}</h2>
      <p className="mt-2 max-w-lg text-sm text-ink-muted">{description}</p>
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}
