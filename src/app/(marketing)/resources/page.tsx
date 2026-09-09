import Link from "next/link";
import { marketingMetadata } from "@/features/marketing/metadata";
import { PageIntro } from "@/features/marketing/page-intro";
import { marketingPaths } from "@/features/marketing/paths";

export const metadata = marketingMetadata(
  "Vellum Resources",
  "Guides and policies for Vellum: features, templates, how the workflow works, security, and pricing.",
  marketingPaths.resources,
);

const LINKS = [
  { href: marketingPaths.features, title: "Features", body: "Contracts, signatures, invoices, payments, team, and more." },
  { href: marketingPaths.templates, title: "Template library", body: "The public catalog for service businesses." },
  { href: marketingPaths.howItWorks, title: "How it works", body: "Create, customize, send, sign, invoice, and record payment." },
  { href: marketingPaths.security, title: "Security", body: "Isolation, authorization, signed documents, audit, and backups." },
  { href: marketingPaths.pricing, title: "Pricing", body: "Plans are not priced yet. See what the product includes." },
  { href: marketingPaths.about, title: "About", body: "Why Vellum exists, without invented company biography." },
] as const;

export default function Page() {
  return (
    <>
      <PageIntro
        title="Resources"
        lede="Read the product, not a blog. These pages describe the workspace that already exists."
      />
      <div className="mx-auto max-w-6xl px-4 pb-16">
        <ul className="grid gap-px overflow-hidden border border-line bg-line md:grid-cols-2">
          {LINKS.map((item) => (
            <li key={item.href} className="bg-paper-raised px-5 py-5">
              <h2 className="font-serif text-2xl">
                <Link href={item.href} className="hover:underline">
                  {item.title}
                </Link>
              </h2>
              <p className="mt-2 text-sm text-ink-muted">{item.body}</p>
            </li>
          ))}
        </ul>
      </div>
    </>
  );
}
