import type { ReactNode } from "react";

export function PortalPanel({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: ReactNode;
}) {
  return (
    <div className="rounded-[var(--radius-lg)] border border-line bg-paper-raised p-4 shadow-[var(--shadow-ambient)]">
      <p className="text-sm font-medium text-ink">{title}</p>
      {description ? <p className="mt-1 text-sm text-ink-muted">{description}</p> : null}
      <div className="mt-3">{children}</div>
    </div>
  );
}
