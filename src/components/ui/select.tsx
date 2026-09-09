import type { SelectHTMLAttributes } from "react";
import { cn } from "@/lib/cn";
import { controlClass, controlInvalidClass } from "@/components/ui/control";

type SelectProps = SelectHTMLAttributes<HTMLSelectElement> & {
  invalid?: boolean;
};

export function Select({ className, invalid, children, ...props }: SelectProps) {
  return (
    <select
      className={cn(controlClass, invalid && controlInvalidClass, className)}
      aria-invalid={invalid || undefined}
      {...props}
    >
      {children}
    </select>
  );
}
