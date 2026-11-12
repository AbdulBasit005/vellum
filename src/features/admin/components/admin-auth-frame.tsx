import type { ReactNode } from "react";

type AdminAuthFrameProps = {
  title: string;
  description: string;
  children: ReactNode;
};

/** Admin sign-in shell — no customer product links. */
export function AdminAuthFrame({ title, description, children }: AdminAuthFrameProps) {
  return (
    <div className="flex min-h-full flex-col items-center justify-center px-4 py-10">
      <div className="w-full max-w-sm">
        <p className="font-serif text-2xl tracking-tight">Vellum Admin</p>
        <h1 className="mt-8 font-serif text-2xl">{title}</h1>
        <p className="mt-2 text-sm text-ink-muted">{description}</p>
        <div className="mt-6">{children}</div>
      </div>
    </div>
  );
}
