import { MarketingHome } from "@/features/marketing/home-page";
import { marketingMetadata } from "@/features/marketing/metadata";
import { getMarketingWorkspaceHref } from "@/features/marketing/session";

export const metadata = marketingMetadata(
  "Vellum | Contracts, Signatures, Invoices & Payments",
  "Create professional contracts, get them signed, send invoices, and track payments in one trusted workspace.",
  "/",
);

export default async function HomePage() {
  const workspaceHref = await getMarketingWorkspaceHref();
  return <MarketingHome workspaceHref={workspaceHref} />;
}
