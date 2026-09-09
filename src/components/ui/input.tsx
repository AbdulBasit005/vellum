import type { InputHTMLAttributes } from "react";
import { cn } from "@/lib/cn";
import { controlClass, controlInvalidClass } from "@/components/ui/control";

type InputProps = InputHTMLAttributes<HTMLInputElement> & {
  invalid?: boolean;
};

export function Input({ className, invalid, ...props }: InputProps) {
  return (
    <input
      className={cn(
        controlClass,
        "placeholder:text-ink-faint",
        invalid && controlInvalidClass,
        className,
      )}
      aria-invalid={invalid || undefined}
      {...props}
    />
  );
}
