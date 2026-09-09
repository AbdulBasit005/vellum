import Link from "next/link";
import { cn } from "@/lib/cn";

const STEPS = [
  { id: "review", label: "Review" },
  { id: "sign", label: "Sign" },
] as const;

export type PortalStep = (typeof STEPS)[number]["id"];

export function PortalStepper({
  current,
  reviewHref,
}: {
  current: PortalStep;
  reviewHref: string;
}) {
  return (
    <ol
      className="flex gap-1 rounded-[var(--radius-md)] border border-line bg-paper-sunken p-1"
      aria-label="Agreement steps"
    >
      {STEPS.map((step) => {
        const isCurrent = current === step.id;
        const isReview = step.id === "review";
        const enabled = isReview || current === "sign";
        const className = cn(
          "flex-1 rounded-[var(--radius-sm)] px-3 py-1.5 text-center text-sm transition-[background-color,color] duration-[var(--duration)] ease-[var(--ease)]",
          isCurrent
            ? "bg-paper-raised font-medium text-seal shadow-[var(--shadow-ambient)]"
            : "text-ink-muted",
          enabled && !isCurrent ? "hover:text-ink" : null,
          !enabled ? "text-ink-faint" : null,
        );

        if (isReview && current === "sign") {
          return (
            <li key={step.id} className="flex-1">
              <Link href={reviewHref} className={cn(className, "block")}>
                {step.label}
              </Link>
            </li>
          );
        }

        return (
          <li key={step.id} className="flex-1">
            <span
              className={className}
              aria-current={isCurrent ? "step" : undefined}
            >
              {step.label}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
