"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { marketingNav, navItemIsActive } from "@/features/marketing/paths";
import { navLinkClass } from "@/features/marketing/cta";

export function MarketingNavLinks({ className }: { className?: string }) {
  const pathname = usePathname();
  return (
    <nav className={className} aria-label="Marketing">
      {marketingNav.map((item) => {
        const active = navItemIsActive(item.href, pathname);
        return (
          <Link
            key={item.href}
            href={item.href}
            className={active ? "whitespace-nowrap text-ink" : navLinkClass}
            aria-current={active ? "page" : undefined}
          >
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
