import { FeaturesPage } from "@/features/marketing/features-page";
import { marketingMetadata } from "@/features/marketing/metadata";
import { marketingPaths } from "@/features/marketing/paths";
import { getMarketingWorkspaceHref } from "@/features/marketing/session";

export const metadata = marketingMetadata(
  "Vellum Features | Contracts, Signatures, Invoices & Payments",
  "Contracts, signatures, a client portal, invoices, a payment ledger, templates, branding, team access, activity, notifications, and a dashboard.",
  marketingPaths.features,
);

export default async function Page() {
  const workspaceHref = await getMarketingWorkspaceHref();
  return <FeaturesPage workspaceHref={workspaceHref} />;
}
