"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { markNotificationReadAction } from "@/features/notifications/actions";

export function NotificationListItem({
  id,
  href,
  children,
}: {
  id: string;
  href: string | null;
  children: ReactNode;
}) {
  if (!href) {
    return (
      <button
        type="button"
        className="block w-full px-4 py-3 text-left hover:bg-paper-sunken"
        onClick={() => {
          void markNotificationReadAction(id);
        }}
      >
        {children}
      </button>
    );
  }

  return (
    <Link
      href={href}
      className="block px-4 py-3 hover:bg-paper-sunken"
      onClick={() => {
        void markNotificationReadAction(id);
      }}
    >
      {children}
    </Link>
  );
}
