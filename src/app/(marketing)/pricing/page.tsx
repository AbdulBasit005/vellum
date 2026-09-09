import { PricingPage } from "@/features/marketing/pricing-page";
import { marketingMetadata } from "@/features/marketing/metadata";
import { marketingPaths } from "@/features/marketing/paths";
import { getMarketingWorkspaceHref } from "@/features/marketing/session";

export const metadata = marketingMetadata(
  "Vellum Pricing",
  "Vellum pricing is coming soon. Create a workspace to use contracts, signatures, invoices, and a payment ledger. Billing is not implemented here.",
  marketingPaths.pricing,
);

export default async function Page() {
  const workspaceHref = await getMarketingWorkspaceHref();
  return <PricingPage workspaceHref={workspaceHref} />;
}
