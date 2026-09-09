"use client";

import { useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { getStartedHref, marketingNav, marketingPaths, navItemIsActive } from "@/features/marketing/paths";
import { primaryCtaClass, secondaryCtaClass } from "@/features/marketing/cta";

export function MarketingMobileMenu({ workspaceHref }: { workspaceHref: string | null }) {
  const [open, setOpen] = useState(false);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const pathname = usePathname();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <div className="lg:hidden">
      <button
        type="button"
        className="inline-flex size-11 items-center justify-center rounded-[var(--radius-md)] hover:bg-paper-sunken"
        aria-expanded={open}
        aria-label="Open menu"
        onClick={() => setOpen(true)}
      >
        <MenuIcon />
      </button>
      <dialog
        ref={dialogRef}
        className="marketing-nav-dialog top-0 left-0 m-0 h-dvh max-h-dvh w-72 max-w-[85vw] border-r border-line bg-paper-raised p-0 text-ink shadow-[var(--shadow-raised)] backdrop:bg-ink/30"
        aria-labelledby={titleId}
        onClose={() => setOpen(false)}
      >
        <div className="flex h-dvh flex-col">
          <div className="flex h-16 shrink-0 items-center justify-between px-3">
            <p id={titleId} className="font-serif text-lg">
              Vellum
            </p>
            <button
              type="button"
              className="inline-flex size-11 items-center justify-center rounded-[var(--radius-md)] hover:bg-paper-sunken"
              aria-label="Close menu"
              onClick={() => setOpen(false)}
            >
              <CloseIcon />
            </button>
          </div>
          <nav className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto px-3 py-2" aria-label="Marketing">
            {marketingNav.map((item) => {
              const active = navItemIsActive(item.href, pathname);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className="flex h-11 items-center px-2.5 text-sm"
                  aria-current={active ? "page" : undefined}
                  onClick={() => setOpen(false)}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>
          <div className="grid shrink-0 gap-2 border-t border-line p-3">
            {workspaceHref ? (
              <Link href={workspaceHref} className={`${primaryCtaClass} w-full`} onClick={() => setOpen(false)}>
                Open workspace
              </Link>
            ) : (
              <>
                <Link
                  href={marketingPaths.signIn}
                  className={`${secondaryCtaClass} w-full`}
                  onClick={() => setOpen(false)}
                >
                  Sign in
                </Link>
                <Link
                  href={getStartedHref(workspaceHref)}
                  className={`${primaryCtaClass} w-full`}
                  onClick={() => setOpen(false)}
                >
                  Get started
                </Link>
              </>
            )}
          </div>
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
