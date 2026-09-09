import { HowItWorksPage } from "@/features/marketing/how-it-works-page";
import { marketingMetadata } from "@/features/marketing/metadata";
import { marketingPaths } from "@/features/marketing/paths";
import { getMarketingWorkspaceHref } from "@/features/marketing/session";

export const metadata = marketingMetadata(
  "How Vellum Works | From Contract to Payment",
  "Create a contract, customize the snapshot, send it through a client portal, collect a signature, then invoice and record payment.",
  marketingPaths.howItWorks,
);

export default async function Page() {
  const workspaceHref = await getMarketingWorkspaceHref();
  return <HowItWorksPage workspaceHref={workspaceHref} />;
}
