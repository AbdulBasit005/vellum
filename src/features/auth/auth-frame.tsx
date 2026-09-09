import type { ReactNode } from "react";
import Link from "next/link";

type AuthFrameProps = {
  title: string;
  description: string;
  children: ReactNode;
};

export function AuthFrame({ title, description, children }: AuthFrameProps) {
  return (
    <div className="flex min-h-full flex-col items-center justify-center px-4 py-10">
      <div className="w-full max-w-sm">
        <Link href="/" className="font-serif text-2xl tracking-tight">
          Vellum
        </Link>
        <h1 className="mt-8 font-serif text-2xl">{title}</h1>
        <p className="mt-2 text-sm text-ink-muted">{description}</p>
        <div className="mt-6">{children}</div>
      </div>
    </div>
  );
}
