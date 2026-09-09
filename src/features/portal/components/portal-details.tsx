import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

export function PortalDetails({ children }: { children: ReactNode }) {
  return (
    <dl className="divide-y divide-line overflow-hidden rounded-[var(--radius-lg)] border border-line bg-paper-raised shadow-[var(--shadow-ambient)]">
      {children}
    </dl>
  );
}

export function PortalDetailRow({
  label,
  value,
  mono,
}: {
  label: string;
  value: string | null | undefined;
  mono?: boolean;
}) {
  return (
    <div className="grid gap-1 px-4 py-3 sm:grid-cols-[8.5rem_1fr] sm:gap-4 sm:py-3.5">
      <dt className="text-sm text-ink-muted">{label}</dt>
      <dd className={cn("break-words text-sm text-ink", mono && "font-mono text-xs")}>
        {value || "—"}
      </dd>
    </div>
  );
}

export function PortalDetailBlock({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <div className="grid gap-1 px-4 py-3 sm:grid-cols-[8.5rem_1fr] sm:gap-4 sm:py-3.5">
      <dt className="text-sm text-ink-muted">{label}</dt>
      <dd className="min-w-0 break-words text-sm text-ink">{children}</dd>
    </div>
  );
}
