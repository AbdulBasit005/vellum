import Link from "next/link";
import { ClosingCta } from "@/features/marketing/closing-cta";
import { PageIntro, SectionShell } from "@/features/marketing/page-intro";
import { getStartedHref } from "@/features/marketing/paths";
import { primaryCtaClass } from "@/features/marketing/cta";

const PLANS = [
  {
    name: "Starter",
    who: "A solo operator issuing a handful of agreements.",
    includes: ["Clients and contracts", "Public template catalog", "Client portal and e-signature", "Invoices and a payment ledger"],
  },
  {
    name: "Professional",
    who: "A studio that needs branding, teammates, and a clearer command center.",
    includes: ["Everything in Starter", "Organization branding", "Team invites and roles", "Dashboard totals"],
  },
  {
    name: "Business",
    who: "A firm that wants the full audit trail, notifications, and backup posture.",
    includes: ["Everything in Professional", "Activity history", "Email notifications", "Backup and restore of database plus uploads"],
  },
] as const;

const FAQ = [
  {
    q: "Does Vellum charge client cards?",
    a: "No. Payments are recorded by your team. There is no Stripe, PayPal, or bank connection in this product.",
  },
  {
    q: "Are the templates legal advice?",
    a: "No. They are business drafting starting points and are not written for a specific jurisdiction. Have qualified counsel review them.",
  },
  {
    q: "Will signed PDFs change if I edit a template later?",
    a: "No. Issued snapshots stay pinned. Signed document bytes are not rewritten when branding or templates change.",
  },
  {
    q: "Do clients need accounts on my team?",
    a: "No. They open a hashed, expiring portal invitation. They are never treated as organization members.",
  },
] as const;

export function PricingPage({ workspaceHref }: { workspaceHref: string | null }) {
  return (
    <>
      <PageIntro
        title="Pricing coming soon."
        lede="Plans are not published yet. The product is ready to use in a workspace. Billing is not implemented on this site."
      >
        <Link href={getStartedHref(workspaceHref)} className={primaryCtaClass}>
          {workspaceHref ? "Open workspace" : "Get started"}
        </Link>
      </PageIntro>

      <SectionShell>
        <h2 className="font-serif text-3xl tracking-tight">What a future plan family looks like</h2>
        <p className="mt-3 max-w-[54ch] text-ink-muted">
          These names describe who the product is for. They are not purchasable tiers and they do not have prices.
        </p>
        <ul className="mt-10 grid gap-px overflow-hidden border border-line bg-line lg:grid-cols-3">
          {PLANS.map((plan) => (
            <li key={plan.name} className="bg-paper-raised px-5 py-6">
              <p className="font-serif text-2xl">{plan.name}</p>
              <p className="mt-2 text-sm text-ink-muted">{plan.who}</p>
              <p className="mt-4 text-sm font-medium">Included in the product today</p>
              <ul className="mt-2 grid gap-1 text-sm text-ink-muted">
                {plan.includes.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
      </SectionShell>

      <SectionShell tone="raised">
        <h2 className="font-serif text-3xl tracking-tight">Questions</h2>
        <dl className="mt-8 grid gap-6 max-w-3xl">
          {FAQ.map((item) => (
            <div key={item.q}>
              <dt className="font-medium">{item.q}</dt>
              <dd className="mt-2 text-ink-muted">{item.a}</dd>
            </div>
          ))}
        </dl>
      </SectionShell>

      <SectionShell tone="seal">
        <ClosingCta workspaceHref={workspaceHref} />
      </SectionShell>
    </>
  );
}
