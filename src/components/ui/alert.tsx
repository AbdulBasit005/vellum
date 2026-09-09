import { cn } from "@/lib/cn";

const tones = {
  danger: "border-danger/30 bg-danger-soft text-danger",
  success: "border-success/30 bg-success-soft text-success",
  warning: "border-warning/30 bg-warning-soft text-warning",
  info: "border-info/30 bg-info-soft text-info",
} as const;

type AlertProps = {
  tone?: keyof typeof tones;
  title: string;
  children?: string;
};

export function Alert({ tone = "info", title, children }: AlertProps) {
  return (
    <div className={cn("rounded-[var(--radius-md)] border px-3 py-2.5", tones[tone])} role="status">
      <p className="text-sm font-medium">{title}</p>
      {children ? <p className="mt-1 break-words text-sm">{children}</p> : null}
    </div>
  );
}
