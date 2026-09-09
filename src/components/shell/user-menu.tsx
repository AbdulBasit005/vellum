"use client";

import { useEffect, useId, useRef, useState } from "react";
import { signOutAction } from "@/features/auth/actions";

type UserMenuProps = {
  name: string;
  email: string;
  organizationName: string;
  role: string;
};

export function UserMenu({ name, email, organizationName, role }: UserMenuProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const menuId = useId();

  useEffect(() => {
    function onPointer(event: PointerEvent) {
      if (!rootRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, []);

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        className="inline-flex h-10 max-w-48 items-center gap-2 rounded-[var(--radius-md)] px-2 hover:bg-paper-sunken"
        aria-expanded={open}
        aria-controls={menuId}
        aria-haspopup="menu"
        onClick={() => setOpen((current) => !current)}
      >
        <span className="grid size-7 place-items-center rounded-full bg-seal text-xs font-medium text-paper-raised">
          {initials(name)}
        </span>
        <span className="hidden min-w-0 text-left md:block">
          <span className="block truncate text-sm font-medium">{name}</span>
          <span className="block truncate text-xs text-ink-muted">{organizationName}</span>
        </span>
      </button>
      {open ? (
        <div
          id={menuId}
          role="menu"
          className="absolute right-0 z-30 mt-1 w-64 rounded-[var(--radius-md)] border border-line bg-paper-raised p-1.5 shadow-[var(--shadow-raised)]"
        >
          <div className="px-2.5 py-2">
            <p className="truncate text-sm font-medium">{name}</p>
            <p className="truncate text-xs text-ink-muted">{email}</p>
            <p className="mt-1 text-xs text-ink-faint">
              {organizationName} · {role.toLowerCase()}
            </p>
          </div>
          <form action={signOutAction}>
            <button
              type="submit"
              role="menuitem"
              className="flex h-9 w-full items-center rounded-[var(--radius-sm)] px-2.5 text-sm hover:bg-paper-sunken"
            >
              Sign out
            </button>
          </form>
        </div>
      ) : null}
    </div>
  );
}

function initials(name: string) {
  return name
    .split(" ")
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}
