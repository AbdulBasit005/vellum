import Link from "next/link";
import { ClosingCta } from "@/features/marketing/closing-cta";
import { marketingMetadata } from "@/features/marketing/metadata";
import { PageIntro, SectionShell } from "@/features/marketing/page-intro";
import { marketingPaths } from "@/features/marketing/paths";
import { getMarketingWorkspaceHref } from "@/features/marketing/session";
import { secondaryCtaClass } from "@/features/marketing/cta";

export const metadata = marketingMetadata(
  "About Vellum",
  "Business paperwork should not be the thing slowing a business down. Vellum is a contract-to-cash workspace for service businesses.",
  marketingPaths.about,
);

const LINES = [
  { title: "Create clearly", body: "Start from a structured template and write the terms you actually intend to send." },
  { title: "Sign confidently", body: "Issue a snapshot. The client signs that version, with consent recorded against it." },
  { title: "Invoice simply", body: "Turn completed work into an issued invoice that does not rewrite itself later." },
  { title: "Track what matters", body: "Record what was paid. Outstanding balance is a ledger, not a guess." },
] as const;

export default async function Page() {
  const workspaceHref = await getMarketingWorkspaceHref();
  return (
    <>
      <PageIntro
        title="Business paperwork should not be the thing slowing a business down."
        lede="Vellum is a contract-to-cash platform for service businesses. It is not an HR system, a payroll product, a project manager, a payment gateway, or an AI contract generator."
      />
      <SectionShell>
        <ul className="grid gap-px overflow-hidden border border-line bg-line md:grid-cols-2">
          {LINES.map((item) => (
            <li key={item.title} className="bg-paper-raised px-5 py-6">
              <h2 className="font-serif text-2xl">{item.title}</h2>
              <p className="mt-2 text-ink-muted">{item.body}</p>
            </li>
          ))}
        </ul>
        <p className="mt-8 max-w-[58ch] text-ink-muted">
          This page does not list founders, offices, funding, customers, or awards. Those facts are not published here.
        </p>
        <Link href={marketingPaths.contact} className={`${secondaryCtaClass} mt-6`}>
          Contact
        </Link>
      </SectionShell>
      <SectionShell tone="seal">
        <ClosingCta workspaceHref={workspaceHref} />
      </SectionShell>
    </>
  );
}
