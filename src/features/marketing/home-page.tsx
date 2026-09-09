import Link from "next/link";
import { LIBRARY_DISCLAIMER_FOOTER, listPopularLibraryTemplates } from "@/features/templates/library";
import { ClosingCta } from "@/features/marketing/closing-cta";
import {
  BrandingCompare,
  BuilderFrame,
  ContractDocumentFrame,
  DashboardFrame,
  InvoiceFrame,
  PortalFrameMock,
  StatusStack,
  TeamFrame,
} from "@/features/marketing/product-frames";
import { TemplateCard } from "@/features/marketing/template-card";
import { getStartedHref, marketingPaths } from "@/features/marketing/paths";
import { primaryCtaClass, secondaryCtaClass } from "@/features/marketing/cta";
import { SectionShell } from "@/features/marketing/page-intro";

const WORKFLOW = [
  { verb: "Create", detail: "Start from a professionally structured template." },
  { verb: "Customize", detail: "Add your client, services, pricing, and clauses." },
  { verb: "Sign", detail: "Send the agreement through a secure client portal." },
  { verb: "Invoice", detail: "Turn completed work into a clear invoice." },
  { verb: "Collect", detail: "Record payments and keep the outstanding balance visible." },
] as const;

const TRUST = [
  {
    title: "Immutable contract snapshots",
    body: "Once a contract is issued, its document snapshot does not silently change when templates are edited.",
  },
  {
    title: "Audit trail",
    body: "Important business activity is recorded in an append-only activity history.",
  },
  {
    title: "Tenant isolation",
    body: "Organization data is scoped to the authenticated organization.",
  },
  {
    title: "Payment ledger",
    body: "Recorded payments are the source of truth for invoice balances. Vellum does not charge cards.",
  },
  {
    title: "Secure signing",
    body: "Signed documents are tied to the issued snapshot and signing evidence. This is a technical record, not a claim of legal validity everywhere.",
  },
  {
    title: "Backup and recovery",
    body: "Database dumps and uploaded files are backed up together, then verified on restore.",
  },
] as const;

export function MarketingHome({ workspaceHref }: { workspaceHref: string | null }) {
  const featured = listPopularLibraryTemplates();
  const start = getStartedHref(workspaceHref);

  return (
    <>
      <section className="mx-auto grid min-h-[calc(100dvh-4rem)] max-w-6xl lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
        <div className="marketing-hero-copy flex flex-col justify-center px-4 py-8 lg:py-10">
          <h1 className="max-w-xl font-serif text-4xl leading-[1.12] tracking-tight text-pretty md:text-5xl lg:text-[3.25rem]">
            From signed agreement to paid invoice.
          </h1>
          <p className="mt-4 max-w-[40ch] text-base text-ink-muted">
            Vellum gives service businesses one trusted workflow to create professional agreements, collect signatures,
            send invoices, and keep payments organized.
          </p>
          <div className="mt-7 flex flex-wrap gap-2">
            {workspaceHref ? (
              <Link href={workspaceHref} className={primaryCtaClass}>
                Open workspace
              </Link>
            ) : (
              <Link href={start} className={primaryCtaClass}>
                Get started
              </Link>
            )}
            <Link href={marketingPaths.templates} className={secondaryCtaClass}>
              Explore templates
            </Link>
          </div>
        </div>
        <div className="marketing-hero-visual grid content-center gap-3 border-t border-line px-4 py-8 lg:border-t-0 lg:border-l lg:px-6">
          <StatusStack />
          <ContractDocumentFrame compact />
        </div>
      </section>

      <SectionShell id="workflow">
        <h2 className="max-w-xl font-serif text-3xl tracking-tight md:text-4xl">
          One workflow from agreement to payment.
        </h2>
        <ol className="mt-10 grid gap-px overflow-hidden border border-line bg-line md:grid-cols-2 lg:grid-cols-5">
          {WORKFLOW.map((step, index) => (
            <li key={step.verb} className="bg-paper-raised px-4 py-5">
              <p className="font-mono text-xs tabular text-ink-faint">{String(index + 1).padStart(2, "0")}</p>
              <p className="mt-2 font-serif text-xl">{step.verb}</p>
              <p className="mt-2 text-sm text-ink-muted">{step.detail}</p>
            </li>
          ))}
        </ol>
      </SectionShell>

      <SectionShell id="contracts" tone="raised">
        <div className="grid gap-10 lg:grid-cols-2 lg:items-start">
          <div>
            <h2 className="max-w-xl font-serif text-3xl tracking-tight md:text-4xl">
              Contracts that look like your business.
            </h2>
            <ul className="mt-6 grid gap-2 text-sm text-ink-muted">
              <li>Professional templates and a structured builder</li>
              <li>Custom clauses, services, and pricing</li>
              <li>Organization branding, client details, and signature blocks</li>
              <li>PDF preview from the stored snapshot</li>
            </ul>
            <Link href={marketingPaths.templates} className={`${primaryCtaClass} mt-8`}>
              Explore contract templates
            </Link>
          </div>
          <BuilderFrame />
        </div>
      </SectionShell>

      <SectionShell id="templates">
        <h2 className="max-w-xl font-serif text-3xl tracking-tight md:text-4xl">Start with a better contract.</h2>
        <p className="mt-3 max-w-[54ch] text-ink-muted">{LIBRARY_DISCLAIMER_FOOTER}</p>
        <div className="mt-8 grid gap-4 md:grid-cols-2">
          {featured.map((template) => (
            <TemplateCard key={template.key} template={template} workspaceHref={workspaceHref} />
          ))}
        </div>
        <Link href={marketingPaths.templates} className={`${secondaryCtaClass} mt-8`}>
          Browse all templates
        </Link>
      </SectionShell>

      <SectionShell id="portal" tone="sunken">
        <div className="grid gap-10 lg:grid-cols-2 lg:items-center">
          <PortalFrameMock />
          <div>
            <h2 className="max-w-xl font-serif text-3xl tracking-tight md:text-4xl">Give clients a better way to sign.</h2>
            <p className="mt-4 max-w-[50ch] text-ink-muted">
              Send a private invitation. The client reviews the issued snapshot, records consent, and signs without
              becoming an organization member.
            </p>
            <ul className="mt-6 grid gap-2 text-sm text-ink-muted">
              <li>Hashed, expiring invitation</li>
              <li>Contract review and PDF access</li>
              <li>Typed signature with evidence</li>
              <li>Branded portal chrome for future renders</li>
            </ul>
          </div>
        </div>
      </SectionShell>

      <SectionShell id="invoices">
        <div className="grid gap-10 lg:grid-cols-2 lg:items-center">
          <div>
            <h2 className="max-w-xl font-serif text-3xl tracking-tight md:text-4xl">
              Know what you have billed, and what has actually been paid.
            </h2>
            <p className="mt-4 max-w-[50ch] text-ink-muted">
              Issue invoices from the same record. Outstanding, partial, and paid state come from the sum of recorded
              payments, not from rewriting the issued invoice.
            </p>
            <p className="mt-4 max-w-[50ch] text-sm text-ink-muted">
              Payments are a manual organization ledger. Vellum does not charge cards, connect a bank, or run a tax
              filing engine.
            </p>
          </div>
          <InvoiceFrame />
        </div>
      </SectionShell>

      <SectionShell id="trust" tone="raised">
        <h2 className="max-w-xl font-serif text-3xl tracking-tight md:text-4xl">Built around records you can trust.</h2>
        <ul className="mt-10 grid gap-px overflow-hidden border border-line bg-line sm:grid-cols-2">
          {TRUST.map((item, index) => (
            <li
              key={item.title}
              className={index === 0 ? "bg-seal px-5 py-5 text-paper-raised" : "bg-paper px-5 py-5"}
            >
              <p className="font-medium">{item.title}</p>
              <p className={`mt-2 text-sm ${index === 0 ? "text-paper-raised/90" : "text-ink-muted"}`}>{item.body}</p>
            </li>
          ))}
        </ul>
        <Link href={marketingPaths.security} className={`${secondaryCtaClass} mt-8`}>
          Read how security works
        </Link>
      </SectionShell>

      <SectionShell id="branding">
        <h2 className="max-w-xl font-serif text-3xl tracking-tight md:text-4xl">Make every document look like yours.</h2>
        <p className="mt-4 max-w-[54ch] text-ink-muted">
          Set your logo, brand color, and company details. They apply to future PDFs and the client portal. Signed
          document bytes are never rewritten.
        </p>
        <div className="mt-8">
          <BrandingCompare />
        </div>
      </SectionShell>

      <SectionShell id="team" tone="sunken">
        <div className="grid gap-10 lg:grid-cols-2 lg:items-center">
          <div>
            <h2 className="max-w-xl font-serif text-3xl tracking-tight md:text-4xl">Your team, without the chaos.</h2>
            <p className="mt-4 max-w-[50ch] text-ink-muted">
              Invite teammates, assign roles, and revoke access. Membership is checked live on protected actions. This
              is workspace access, not HR or payroll.
            </p>
          </div>
          <TeamFrame />
        </div>
      </SectionShell>

      <SectionShell id="dashboard">
        <h2 className="max-w-xl font-serif text-3xl tracking-tight md:text-4xl">
          See the state of your business at a glance.
        </h2>
        <p className="mt-4 max-w-[50ch] text-ink-muted">
          The dashboard aggregates clients, contracts waiting on signature, outstanding invoices, and recorded payments.
        </p>
        <div className="mt-8">
          <DashboardFrame />
        </div>
      </SectionShell>

      <SectionShell tone="seal">
        <ClosingCta workspaceHref={workspaceHref} />
      </SectionShell>
    </>
  );
}
