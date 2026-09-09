import type { AnchorHTMLAttributes, ReactNode } from "react";
import { cn } from "@/lib/cn";

const variants = {
  primary:
    "bg-seal text-paper-raised hover:bg-seal-hover",
  secondary:
    "border border-line bg-paper-raised text-ink hover:border-line-strong hover:bg-paper",
} as const;

type PortalActionLinkProps = AnchorHTMLAttributes<HTMLAnchorElement> & {
  variant?: keyof typeof variants;
  children: ReactNode;
};

export function PortalActionLink({
  variant = "secondary",
  className,
  children,
  ...props
}: PortalActionLinkProps) {
  return (
    <a
      className={cn(
        "inline-flex h-10 items-center justify-center rounded-[var(--radius-md)] px-3 text-sm font-medium transition-[background-color,border-color,color] duration-[var(--duration)] ease-[var(--ease)]",
        variants[variant],
        className,
      )}
      {...props}
    >
      {children}
    </a>
  );
}
