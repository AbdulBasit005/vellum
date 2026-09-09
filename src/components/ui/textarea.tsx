import type { TextareaHTMLAttributes } from "react";
import { cn } from "@/lib/cn";
import { controlInvalidClass } from "@/components/ui/control";

type TextareaProps = TextareaHTMLAttributes<HTMLTextAreaElement> & {
  invalid?: boolean;
};

export function Textarea({ className, invalid, ...props }: TextareaProps) {
  return (
    <textarea
      className={cn(
        "w-full min-w-0 rounded-[var(--radius-md)] border border-line bg-paper-raised px-3 py-2 text-ink",
        "text-base md:text-sm focus:border-seal",
        "disabled:bg-paper-sunken disabled:text-ink-faint",
        invalid && controlInvalidClass,
        className,
      )}
      aria-invalid={invalid || undefined}
      {...props}
    />
  );
}
