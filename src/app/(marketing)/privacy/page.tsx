import Link from "next/link";
import { marketingMetadata } from "@/features/marketing/metadata";
import { PageIntro } from "@/features/marketing/page-intro";
import { marketingPaths } from "@/features/marketing/paths";

export const metadata = marketingMetadata(
  "Privacy | Vellum",
  "The Vellum privacy policy is not published yet.",
  marketingPaths.privacy,
);

export default function Page() {
  return (
    <PageIntro
      title="Privacy policy coming soon."
      lede="This is a placeholder. A privacy policy has not been published, and this page is not legal advice."
    >
      <p className="max-w-[54ch] text-sm text-ink-muted">
        When a policy exists, it will live at this URL. Until then, see{" "}
        <Link href={marketingPaths.contact} className="text-seal hover:underline">
          Contact
        </Link>
        .
      </p>
    </PageIntro>
  );
}
