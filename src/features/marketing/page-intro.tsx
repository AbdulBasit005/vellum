import type { ReactNode } from "react";

export function PageIntro({
  title,
  lede,
  children,
}: {
  title: string;
  lede: string;
  children?: ReactNode;
}) {
  return (
    <header className="mx-auto max-w-6xl px-4 py-12 md:py-16">
      <h1 className="max-w-3xl font-serif text-4xl tracking-tight text-pretty md:text-5xl">{title}</h1>
      <p className="mt-4 max-w-[58ch] text-ink-muted">{lede}</p>
      {children ? <div className="mt-6">{children}</div> : null}
    </header>
  );
}

export function SectionShell({
  id,
  children,
  tone = "paper",
}: {
  id?: string;
  children: ReactNode;
  tone?: "paper" | "raised" | "sunken" | "seal";
}) {
  const bg =
    tone === "raised"
      ? "border-t border-line bg-paper-raised"
      : tone === "sunken"
        ? "border-t border-line bg-paper-sunken"
        : tone === "seal"
          ? "bg-seal text-paper-raised"
          : "border-t border-line";
  return (
    <section id={id} className={bg}>
      <div className="mx-auto max-w-6xl px-4 py-16 md:py-20">{children}</div>
    </section>
  );
}
