import Link from "next/link";
import type { ReactNode } from "react";

function SecureLockIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 16 16"
      className="size-3.5 shrink-0 text-seal"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
    >
      <rect x="3.25" y="7" width="9.5" height="6.75" rx="1.25" />
      <path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2" strokeLinecap="round" />
    </svg>
  );
}

export function PortalFrame({
  children,
  organizationName = "Client portal",
  logoDataUrl,
  textureDataUrl,
  brandColor,
}: {
  children: ReactNode;
  organizationName?: string;
  logoDataUrl?: string | null;
  textureDataUrl?: string | null;
  brandColor?: string | null;
}) {
  const accent = brandColor && /^#[0-9A-Fa-f]{6}$/.test(brandColor) ? brandColor : undefined;

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-paper">
      <a
        href="#portal-main"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-[var(--radius-md)] focus:bg-paper-raised focus:px-3 focus:py-2 focus:text-sm focus:font-medium focus:shadow-[var(--shadow-raised)]"
      >
        Skip to content
      </a>
      <header className="shrink-0 border-b border-line bg-paper-raised shadow-[var(--shadow-ambient)]">
        {accent ? <div aria-hidden="true" className="h-0.5 w-full" style={{ backgroundColor: accent }} /> : null}
        <div className="flex items-center justify-between gap-4 px-4 py-3 md:px-6">
          <div className="flex min-w-0 items-center gap-3">
            {logoDataUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={logoDataUrl}
                alt=""
                className="h-9 w-auto max-w-[10rem] object-contain"
              />
            ) : null}
            <div className="min-w-0">
              <p
                className="truncate font-serif text-lg leading-tight tracking-tight"
                style={accent ? { color: accent } : undefined}
              >
                {organizationName}
              </p>
              <p className="text-xs text-ink-faint">Client portal</p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-1.5 rounded-[var(--radius-sm)] border border-line bg-paper px-2.5 py-1.5 text-xs text-ink-muted">
            <SecureLockIcon />
            <span>Secure review</span>
          </div>
        </div>
      </header>
      <main id="portal-main" className="relative flex min-h-0 flex-1 flex-col overflow-hidden">
        {textureDataUrl ? (
          <div
            aria-hidden
            className="pointer-events-none absolute inset-0 bg-cover bg-center opacity-[0.06]"
            style={{ backgroundImage: `url(${textureDataUrl})` }}
          />
        ) : null}
        <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden">{children}</div>
      </main>
      <footer className="shrink-0 border-t border-line bg-paper-raised px-4 py-2.5 text-xs text-ink-faint md:px-6">
        Powered by{" "}
        <Link href="/" className="text-ink-muted underline-offset-2 hover:text-ink hover:underline">
          Vellum
        </Link>
      </footer>
    </div>
  );
}
