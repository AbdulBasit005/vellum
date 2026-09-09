import type { ReactNode } from "react";

export function PortalPageHeader({
  eyebrow,
  title,
  badges,
}: {
  eyebrow?: ReactNode;
  title: string;
  badges?: ReactNode;
}) {
  return (
    <header className="min-w-0">
      {eyebrow ? <div className="text-sm text-ink-muted">{eyebrow}</div> : null}
      <h1 className="mt-1 break-words font-serif text-2xl leading-tight tracking-tight text-pretty md:text-[1.625rem]">
        {title}
      </h1>
      {badges ? <div className="mt-2.5 flex flex-wrap items-center gap-2">{badges}</div> : null}
    </header>
  );
}
