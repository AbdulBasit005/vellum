import type { ReactNode } from "react";
import Link from "next/link";
import { primaryCtaClass } from "@/features/marketing/cta";

export function FeatureBlock({
  title,
  body,
  benefits,
  visual,
  cta,
  invert = false,
}: {
  title: string;
  body: string;
  benefits: string[];
  visual: ReactNode;
  cta: { href: string; label: string };
  invert?: boolean;
}) {
  return (
    <section className="border-t border-line">
      <div
        className={`mx-auto grid max-w-6xl gap-10 px-4 py-16 md:py-20 lg:grid-cols-2 lg:items-center ${
          invert ? "lg:[&>*:first-child]:order-2" : ""
        }`}
      >
        <div>
          <h2 className="max-w-xl font-serif text-3xl tracking-tight md:text-4xl">{title}</h2>
          <p className="mt-4 max-w-[54ch] text-ink-muted">{body}</p>
          <ul className="mt-6 grid gap-2 text-sm text-ink-muted">
            {benefits.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
          <Link href={cta.href} className={`${primaryCtaClass} mt-8`}>
            {cta.label}
          </Link>
        </div>
        <div className="min-w-0">{visual}</div>
      </div>
    </section>
  );
}
