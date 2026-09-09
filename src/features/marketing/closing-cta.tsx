import Link from "next/link";
import { getStartedHref, marketingPaths } from "@/features/marketing/paths";
import {
  onSealPrimaryCtaClass,
  onSealSecondaryCtaClass,
  primaryCtaClass,
  secondaryCtaClass,
} from "@/features/marketing/cta";

export function ClosingCta({
  workspaceHref,
  tone = "seal",
}: {
  workspaceHref: string | null;
  tone?: "seal" | "paper";
}) {
  const start = getStartedHref(workspaceHref);
  const primary = tone === "seal" ? onSealPrimaryCtaClass : primaryCtaClass;
  const secondary = tone === "seal" ? onSealSecondaryCtaClass : secondaryCtaClass;
  return (
    <div className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
      <div className="max-w-xl">
        <h2 className="font-serif text-3xl tracking-tight md:text-4xl">
          Move from agreement to payment with confidence.
        </h2>
        <p className={`mt-3 ${tone === "seal" ? "text-paper-raised/80" : "text-ink-muted"}`}>
          Create your first professional contract and keep the rest of the workflow in one place.
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        {workspaceHref ? (
          <Link href={workspaceHref} className={primary}>
            Open workspace
          </Link>
        ) : (
          <Link href={start} className={primary}>
            Get started
          </Link>
        )}
        <Link href={marketingPaths.templates} className={secondary}>
          Explore templates
        </Link>
      </div>
    </div>
  );
}
