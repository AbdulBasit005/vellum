"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useState, useSyncExternalStore } from "react";

const CommandPalette = dynamic(
  () => import("@/components/shell/command-palette").then((mod) => mod.CommandPalette),
  { ssr: false },
);

/**
 * Defers the command-palette chunk until the user opens it (button or ⌘K / Ctrl+K).
 */
export function CommandPaletteLazy({ role }: { role: string }) {
  const [active, setActive] = useState(false);
  const shortcut = useSyncExternalStore(
    () => () => {},
    () => (/Mac|iPhone|iPad/.test(navigator.platform) ? "⌘K" : "Ctrl+K"),
    () => "Ctrl+K",
  );

  const open = useCallback(() => {
    setActive(true);
  }, []);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        open();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  if (active) {
    return <CommandPalette role={role} initialOpen />;
  }

  return (
    <>
      <button
        type="button"
        className="hidden h-10 min-w-48 items-center justify-between gap-6 rounded-[var(--radius-md)] border border-line bg-paper-raised px-3 text-sm text-ink-muted hover:border-line-strong md:inline-flex"
        onClick={open}
      >
        <span>Search…</span>
        <kbd className="font-mono text-xs text-ink-faint">{shortcut}</kbd>
      </button>
      <button
        type="button"
        className="inline-flex size-10 items-center justify-center rounded-[var(--radius-md)] text-ink hover:bg-paper-sunken md:hidden"
        onClick={open}
        aria-label="Open search"
      >
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <circle cx="11" cy="11" r="7" stroke="currentColor" strokeWidth="1.75" />
          <path d="M20 20L16.5 16.5" stroke="currentColor" strokeWidth="1.75" />
        </svg>
      </button>
    </>
  );
}
