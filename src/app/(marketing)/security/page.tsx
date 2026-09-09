import { SecurityPage } from "@/features/marketing/security-page";
import { marketingMetadata } from "@/features/marketing/metadata";
import { marketingPaths } from "@/features/marketing/paths";
import { getMarketingWorkspaceHref } from "@/features/marketing/session";

export const metadata = marketingMetadata(
  "Vellum Security",
  "How Vellum isolates organization data, authorizes members, hashes portal tokens, stores signed PDFs, audits activity, and backs up PostgreSQL with uploads.",
  marketingPaths.security,
);

export default async function Page() {
  const workspaceHref = await getMarketingWorkspaceHref();
  return <SecurityPage workspaceHref={workspaceHref} />;
}
