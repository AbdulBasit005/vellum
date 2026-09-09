"use client";

import { useEffect, useId, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { allNavItems, navItemsForRole } from "@/lib/navigation";

export function CommandPalette({ role, initialOpen = false }: { role: string; initialOpen?: boolean }) {
  const router = useRouter();
  const items = navItemsForRole(role, allNavItems);
  const [open, setOpen] = useState(initialOpen);
  const [query, setQuery] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const shortcut = useSyncExternalStore(
    () => () => {},
    () => (/Mac|iPhone|iPad/.test(navigator.platform) ? "⌘K" : "Ctrl+K"),
    () => "Ctrl+K",
  );

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter((item) =>
      [item.label, ...item.keywords].some((value) => value.toLowerCase().includes(q)),
    );
  }, [items, query]);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setOpen((current) => !current);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open) {
      if (!dialog.open) dialog.showModal();
      inputRef.current?.focus();
    } else if (dialog.open) {
      dialog.close();
    }
  }, [open]);

  function go(href: string) {
    setOpen(false);
    setQuery("");
    router.push(href);
  }

  return (
    <>
      <button
        type="button"
        className="hidden h-10 min-w-48 items-center justify-between gap-6 rounded-[var(--radius-md)] border border-line bg-paper-raised px-3 text-sm text-ink-muted hover:border-line-strong md:inline-flex"
        onClick={() => setOpen(true)}
      >
        <span>Search…</span>
        <kbd className="font-mono text-xs text-ink-faint">{shortcut}</kbd>
      </button>
      <button
        type="button"
        className="inline-flex size-10 items-center justify-center rounded-[var(--radius-md)] text-ink hover:bg-paper-sunken md:hidden"
        onClick={() => setOpen(true)}
        aria-label="Open search"
      >
        <SearchIcon />
      </button>
      <dialog
        ref={dialogRef}
        className="w-[min(32rem,calc(100vw-1.5rem))] overflow-hidden overscroll-contain rounded-[var(--radius-lg)] border border-line bg-paper-raised p-0 text-ink shadow-[var(--shadow-raised)] backdrop:bg-ink/30"
        aria-labelledby={titleId}
        onClose={() => {
          setOpen(false);
          setQuery("");
        }}
      >
        <h2 id={titleId} className="sr-only">
          Search
        </h2>
        <form
          method="dialog"
          onSubmit={(event) => {
            event.preventDefault();
            if (results[0]) go(results[0].href);
          }}
        >
          <input
            ref={inputRef}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Go to a page…"
            className="h-12 w-full border-b border-line bg-transparent px-4 text-base"
            autoComplete="off"
            spellCheck={false}
          />
        </form>
        <ul className="max-h-72 overflow-auto p-1.5">
          {results.length === 0 ? (
            <li className="px-3 py-4 text-sm text-ink-muted">No matching pages.</li>
          ) : (
            results.map((item) => (
              <li key={item.href}>
                <button
                  type="button"
                  className="flex w-full rounded-[var(--radius-sm)] px-3 py-2 text-left text-sm hover:bg-paper-sunken"
                  onClick={() => go(item.href)}
                >
                  {item.label}
                </button>
              </li>
            ))
          )}
        </ul>
      </dialog>
    </>
  );
}

function SearchIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="11" cy="11" r="7" stroke="currentColor" strokeWidth="1.75" />
      <path d="M20 20L16.5 16.5" stroke="currentColor" strokeWidth="1.75" />
    </svg>
  );
}
