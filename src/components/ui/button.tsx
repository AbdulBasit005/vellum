import type { ButtonHTMLAttributes } from "react";
import { cn } from "@/lib/cn";

const variants = {
  primary:
    "bg-seal text-paper-raised hover:bg-seal-hover disabled:bg-line disabled:text-ink-faint",
  secondary:
    "bg-paper-raised text-ink border border-line hover:border-line-strong hover:bg-paper disabled:text-ink-faint",
  ghost: "text-ink hover:bg-paper-sunken disabled:text-ink-faint",
  danger: "bg-danger text-paper-raised hover:opacity-90 disabled:bg-line",
} as const;

const sizes = {
  sm: "h-8 px-2.5 text-sm",
  md: "h-10 px-3",
  lg: "h-10 px-3.5",
} as const;

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: keyof typeof variants;
  size?: keyof typeof sizes;
  pending?: boolean;
};

export function Button({
  className,
  variant = "primary",
  size = "md",
  pending = false,
  disabled,
  children,
  ...props
}: ButtonProps) {
  return (
    <button
      className={cn(
        "inline-flex items-center justify-center gap-2 rounded-[var(--radius-md)] font-medium transition-[background-color,border-color,opacity,transform] duration-[var(--duration)] ease-[var(--ease)] disabled:cursor-not-allowed",
        variants[variant],
        sizes[size],
        className,
      )}
      disabled={disabled || pending}
      {...props}
    >
      {pending ? <span aria-hidden="true" className="size-3.5 animate-pulse rounded-full bg-current" /> : null}
      {children}
    </button>
  );
}
