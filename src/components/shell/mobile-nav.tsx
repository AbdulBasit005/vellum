"use client";

import { useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { allNavItems, navItemsForRole } from "@/lib/navigation";
import { cn } from "@/lib/cn";

type MobileNavProps = {
  organizationName: string;
  role: string;
};

export function MobileNav({ organizationName, role }: MobileNavProps) {
  const pathname = usePathname();
  const items = navItemsForRole(role, allNavItems);
  const [open, setOpen] = useState(false);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <div className="flex h-12 items-center justify-between border-b border-line bg-paper-raised px-3 md:hidden">
      <button
        type="button"
        className="inline-flex size-10 items-center justify-center rounded-[var(--radius-md)] hover:bg-paper-sunken"
        aria-expanded={open}
        aria-label="Open menu"
        onClick={() => setOpen(true)}
      >
        <MenuIcon />
      </button>
      <Link href="/dashboard" className="font-serif text-lg">
        Vellum
      </Link>
      <span className="w-10" aria-hidden="true" />
      <dialog
        ref={dialogRef}
        className="top-0 left-0 m-0 h-dvh max-h-dvh w-72 max-w-[85vw] border-r border-line bg-paper-raised p-0 text-ink shadow-[var(--shadow-raised)] backdrop:bg-ink/30"
        aria-labelledby={titleId}
        onClose={() => setOpen(false)}
      >
        <div className="flex h-dvh flex-col">
          <div className="flex h-12 shrink-0 items-center justify-between px-3">
            <p id={titleId} className="font-serif text-lg">
              Vellum
            </p>
            <button
              type="button"
              className="inline-flex size-10 items-center justify-center rounded-[var(--radius-md)] hover:bg-paper-sunken"
              aria-label="Close menu"
              onClick={() => setOpen(false)}
            >
              <CloseIcon />
            </button>
          </div>
          <nav className="min-h-0 flex-1 overflow-y-auto px-2 py-2" aria-label="Primary">
            <ul className="grid gap-0.5">
              {items.map((item) => {
                const current = pathname === item.href;
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      aria-current={current ? "page" : undefined}
                      onClick={() => setOpen(false)}
                      className={cn(
                        "flex h-10 items-center rounded-[var(--radius-md)] px-2.5 text-sm",
                        current ? "bg-seal-soft text-seal" : "hover:bg-paper-sunken",
                      )}
                    >
                      {item.label}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>
          <p className="shrink-0 border-t border-line px-4 py-3 text-xs text-ink-muted">{organizationName}</p>
        </div>
      </dialog>
    </div>
  );
}

function MenuIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M4 7h16M4 12h16M4 17h16" stroke="currentColor" strokeWidth="1.75" />
    </svg>
  );
}

function CloseIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="1.75" />
    </svg>
  );
}
