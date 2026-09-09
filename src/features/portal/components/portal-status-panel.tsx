import type { ReactNode } from "react";

export function PortalStatusPanel({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-1 items-start justify-center overflow-y-auto px-4 py-10 md:items-center md:py-16">
      <div className="w-full max-w-lg">{children}</div>
    </div>
  );
}
