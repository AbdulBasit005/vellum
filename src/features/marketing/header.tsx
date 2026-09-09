import Link from "next/link";
import { getStartedHref, marketingPaths } from "@/features/marketing/paths";
import { primaryCtaClass, secondaryCtaClass } from "@/features/marketing/cta";
import { MarketingMobileMenu } from "@/features/marketing/mobile-menu";
import { MarketingNavLinks } from "@/features/marketing/nav-links";

export function MarketingHeader({ workspaceHref }: { workspaceHref: string | null }) {
  return (
    <header className="sticky top-0 z-20 h-16 border-b border-line bg-paper">
      <div className="mx-auto flex h-full max-w-6xl items-center justify-between gap-4 px-4">
        <Link href={marketingPaths.home} className="shrink-0 font-serif text-lg tracking-tight">
          Vellum
        </Link>
        <MarketingNavLinks className="hidden items-center gap-4 text-sm lg:flex" />
        <div className="hidden items-center gap-2 lg:flex">
          {workspaceHref ? (
            <Link href={workspaceHref} className={primaryCtaClass}>
              Open workspace
            </Link>
          ) : (
            <>
              <Link href={marketingPaths.signIn} className={secondaryCtaClass}>
                Sign in
              </Link>
              <Link href={getStartedHref(workspaceHref)} className={primaryCtaClass}>
                Get started
              </Link>
            </>
          )}
        </div>
        <MarketingMobileMenu workspaceHref={workspaceHref} />
      </div>
    </header>
  );
}
