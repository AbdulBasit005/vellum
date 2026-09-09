import Link from "next/link";
import { marketingMetadata } from "@/features/marketing/metadata";
import { PageIntro } from "@/features/marketing/page-intro";
import { marketingPaths } from "@/features/marketing/paths";

export const metadata = marketingMetadata(
  "Terms | Vellum",
  "The Vellum terms of service are not published yet.",
  marketingPaths.terms,
);

export default function Page() {
  return (
    <PageIntro
      title="Terms of service coming soon."
      lede="This is a placeholder. Terms have not been published, and this page is not a contract."
    >
      <p className="max-w-[54ch] text-sm text-ink-muted">
        When terms exist, they will live at this URL. Until then, see{" "}
        <Link href={marketingPaths.contact} className="text-seal hover:underline">
          Contact
        </Link>
        .
      </p>
    </PageIntro>
  );
}
