import type { ReactNode } from "react";
import { MarketingFooter } from "@/features/marketing/footer";
import { MarketingHeader } from "@/features/marketing/header";
import { getMarketingWorkspaceHref } from "@/features/marketing/session";
import "@/features/marketing/marketing.css";

export default async function MarketingLayout({ children }: { children: ReactNode }) {
  const workspaceHref = await getMarketingWorkspaceHref();

  return (
    <div>
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:left-3 focus:top-3 focus:z-40 focus:bg-paper-raised focus:px-3 focus:py-2"
      >
        Skip to content
      </a>
      <MarketingHeader workspaceHref={workspaceHref} />
      <main id="main">{children}</main>
      <MarketingFooter workspaceHref={workspaceHref} />
    </div>
  );
}
