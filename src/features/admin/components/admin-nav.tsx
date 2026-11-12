import Link from "next/link";
import { adminNavModules } from "@/features/admin/registry";
import { adminSignOutAction } from "@/features/admin/auth/actions";

export function AdminNav({ email }: { email: string }) {
  return (
    <header className="border-b border-line bg-paper-raised">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3">
        <div className="flex flex-wrap items-center gap-4">
          <span className="font-serif text-lg tracking-tight">Vellum Admin</span>
          <nav className="flex flex-wrap gap-3 text-sm" aria-label="Admin">
            {adminNavModules().map((module) => (
              <Link key={module.key} href={module.route} className="text-ink-muted hover:text-ink">
                {module.label}
              </Link>
            ))}
          </nav>
        </div>
        <div className="flex items-center gap-3 text-sm">
          <span className="text-ink-muted">{email}</span>
          <form action={adminSignOutAction}>
            <button
              type="submit"
              className="rounded-[var(--radius-md)] border border-line px-2.5 py-1.5 hover:border-line-strong"
            >
              Sign out
            </button>
          </form>
        </div>
      </div>
    </header>
  );
}
