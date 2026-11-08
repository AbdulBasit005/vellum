import Link from "next/link";
import { cn } from "@/lib/cn";

export const BUILDER_STEPS = [
  { id: "choose", label: "Start" },
  { id: "template", label: "Template" },
  { id: "parties", label: "Parties" },
  { id: "details", label: "Details" },
  { id: "services", label: "Services" },
  { id: "clauses", label: "Clauses" },
  { id: "signatures", label: "Signatures" },
  { id: "preview", label: "Preview" },
] as const;

export type BuilderStep = (typeof BUILDER_STEPS)[number]["id"];
export type InnerBuilderStep = Exclude<BuilderStep, "choose" | "template" | "parties">;

const INNER_STEPS: InnerBuilderStep[] = ["details", "services", "clauses", "signatures", "preview"];

export function isBuilderStep(value: string | undefined): value is BuilderStep {
  return BUILDER_STEPS.some((step) => step.id === value);
}

export function isInnerBuilderStep(value: string | undefined): value is InnerBuilderStep {
  return INNER_STEPS.includes(value as InnerBuilderStep);
}

export function innerStepsFor(_mode: "template" | "custom"): InnerBuilderStep[] {
  return INNER_STEPS;
}

export function builderHref(input: {
  step: BuilderStep;
  templateId?: string;
  templateVersion?: number;
  clientId?: string;
  blank?: boolean;
  custom?: boolean;
  q?: string;
  category?: string;
}) {
  const params = new URLSearchParams();
  if (input.blank) {
    params.set("blank", "1");
    const query = params.toString();
    return query ? `/contracts/new?${query}` : "/contracts/new";
  }
  if (input.custom) params.set("mode", "custom");
  params.set("step", input.step);
  if (input.templateId) params.set("templateId", input.templateId);
  if (input.templateVersion) params.set("templateVersion", String(input.templateVersion));
  if (input.clientId) params.set("clientId", input.clientId);
  if (input.q) params.set("q", input.q);
  if (input.category) params.set("category", input.category);
  return `/contracts/new?${params.toString()}`;
}

export function BuilderStepper({
  current,
  templateId,
  templateVersion,
  clientId,
  mode = "template",
  onInnerStep,
}: {
  current: BuilderStep;
  templateId?: string;
  templateVersion?: number;
  clientId?: string;
  mode?: "template" | "custom";
  onInnerStep?: (step: InnerBuilderStep) => void;
}) {
  const custom = mode === "custom";
  const steps = BUILDER_STEPS.filter((step) => {
    if (custom) {
      return step.id !== "choose" && step.id !== "template";
    }
    return !templateId || step.id !== "choose";
  });
  return (
    <ol className="flex flex-wrap gap-1 border-b border-line" aria-label="Contract builder steps">
      {steps.map((step, index) => {
        const inner = isInnerBuilderStep(step.id);
        const enabled =
          step.id === "choose" ||
          step.id === "template" ||
          (step.id === "parties" && (custom || Boolean(templateId))) ||
          (inner && (custom || Boolean(templateId)) && Boolean(clientId));
        const isCurrent = current === step.id;
        const className = cn(
          "-mb-px border-b-2 px-3 py-2 text-sm",
          isCurrent ? "border-seal text-seal" : "border-transparent text-ink-muted",
          enabled && !isCurrent ? "hover:text-ink" : null,
          !enabled ? "text-ink-faint" : null,
        );
        const label = `${index + 1}. ${step.label}`;
        if (!enabled) {
          return (
            <li key={step.id}>
              <span className={className}>{label}</span>
            </li>
          );
        }
        if (onInnerStep && isInnerBuilderStep(step.id)) {
          const innerStep = step.id;
          return (
            <li key={step.id}>
              <button
                type="button"
                aria-current={isCurrent ? "step" : undefined}
                className={className}
                onClick={() => onInnerStep(innerStep)}
              >
                {label}
              </button>
            </li>
          );
        }
        return (
          <li key={step.id}>
            <Link
              href={builderHref({
                step: step.id,
                templateId,
                templateVersion,
                clientId,
                custom,
              })}
              aria-current={isCurrent ? "step" : undefined}
              className={className}
            >
              {label}
            </Link>
          </li>
        );
      })}
    </ol>
  );
}
