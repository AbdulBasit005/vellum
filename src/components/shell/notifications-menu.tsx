"use client";

import { useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import { markNotificationReadAction } from "@/features/notifications/actions";

export type NotificationItem = {
  id: string;
  title: string;
  body: string;
  href: string | null;
  createdAt: string;
  read: boolean;
};

type NotificationsMenuProps = {
  items: NotificationItem[];
};

export function NotificationsMenu({ items }: NotificationsMenuProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const menuId = useId();
  const unread = items.filter((item) => !item.read).length;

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
        className="relative inline-flex size-10 items-center justify-center rounded-[var(--radius-md)] hover:bg-paper-sunken"
        aria-expanded={open}
        aria-controls={menuId}
        aria-haspopup="true"
        aria-label={unread ? `Notifications, ${unread} unread` : "Notifications"}
        onClick={() => setOpen((current) => !current)}
      >
        <BellIcon />
        {unread > 0 ? (
          <span className="absolute right-2 top-2 size-1.5 rounded-full bg-danger" aria-hidden="true" />
        ) : null}
      </button>
      {open ? (
        <div
          id={menuId}
          className="absolute right-0 z-30 mt-1 w-80 rounded-[var(--radius-md)] border border-line bg-paper-raised shadow-[var(--shadow-raised)]"
        >
          <p className="border-b border-line px-3 py-2 text-sm font-medium">Notifications</p>
          {items.length === 0 ? (
            <p className="px-3 py-6 text-sm text-ink-muted">No notifications yet.</p>
          ) : (
            <ul className="max-h-80 overflow-auto">
              {items.map((item) => (
                <li key={item.id} className="border-b border-line last:border-b-0">
                  {item.href ? (
                    <Link
                      href={item.href}
                      className="block px-3 py-2.5 hover:bg-paper-sunken"
                      onClick={() => {
                        void markNotificationReadAction(item.id);
                        setOpen(false);
                      }}
                    >
                      <NotificationBody item={item} />
                    </Link>
                  ) : (
                    <button
                      type="button"
                      className="block w-full px-3 py-2.5 text-left hover:bg-paper-sunken"
                      onClick={() => {
                        void markNotificationReadAction(item.id);
                      }}
                    >
                      <NotificationBody item={item} />
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
          <p className="border-t border-line px-3 py-2">
            <Link
              href="/notifications"
              className="text-sm text-seal hover:underline"
              onClick={() => setOpen(false)}
            >
              View all
            </Link>
          </p>
        </div>
      ) : null}
    </div>
  );
}

function NotificationBody({ item }: { item: NotificationItem }) {
  return (
    <>
      <p className="text-sm font-medium">
        {item.title}
        {!item.read ? <span className="ml-2 text-xs text-seal">Unread</span> : null}
      </p>
      <p className="mt-0.5 text-sm text-ink-muted">{item.body}</p>
    </>
  );
}

function BellIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M6 9a6 6 0 1 1 12 0c0 4 1.5 5.5 2 6H4c.5-.5 2-2 2-6Z"
        stroke="currentColor"
        strokeWidth="1.75"
      />
      <path d="M10 18a2 2 0 0 0 4 0" stroke="currentColor" strokeWidth="1.75" />
    </svg>
  );
}
