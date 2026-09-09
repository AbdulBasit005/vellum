"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { navItemsForRole, primaryNav, utilityNav } from "@/lib/navigation";
import { cn } from "@/lib/cn";
import { MobileNav } from "@/components/shell/mobile-nav";

type SidebarProps = {
  organizationName: string;
  role: string;
};

export function Sidebar({ organizationName, role }: SidebarProps) {
  const pathname = usePathname();
  return (
    <>
      <aside className="hidden w-56 shrink-0 border-r border-line bg-paper-raised md:sticky md:top-0 md:flex md:h-dvh md:flex-col md:self-start">
        <div className="flex h-12 items-center px-4">
          <Link href="/dashboard" className="font-serif text-lg tracking-tight">
            Vellum
          </Link>
        </div>
        <nav className="flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto px-2 py-3" aria-label="Primary">
          <NavGroup items={navItemsForRole(role, primaryNav)} pathname={pathname} />
          <NavGroup items={navItemsForRole(role, utilityNav)} pathname={pathname} />
        </nav>
        <p className="truncate border-t border-line px-4 py-3 text-xs text-ink-muted">
          {organizationName}
        </p>
      </aside>
      <MobileNav organizationName={organizationName} role={role} />
    </>
  );
}

function NavGroup({
  items,
  pathname,
}: {
  items: { href: string; label: string }[];
  pathname: string;
}) {
  return (
    <ul className="grid gap-0.5">
      {items.map((item) => {
        const current = pathname === item.href || pathname.startsWith(`${item.href}/`);
        return (
          <li key={item.href}>
            <Link
              href={item.href}
              aria-current={current ? "page" : undefined}
              className={cn(
                "flex h-9 items-center rounded-[var(--radius-md)] px-2.5 text-sm",
                current ? "bg-seal-soft text-seal" : "text-ink hover:bg-paper-sunken",
              )}
            >
              {item.label}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
