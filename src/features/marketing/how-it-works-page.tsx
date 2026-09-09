import {
  BuilderFrame,
  InvoiceFrame,
  InvitationFrame,
  PaymentHistoryFrame,
  PortalFrameMock,
  TemplateLibraryFrame,
} from "@/features/marketing/product-frames";
import { ClosingCta } from "@/features/marketing/closing-cta";
import { PageIntro, SectionShell } from "@/features/marketing/page-intro";

const STEPS = [
  {
    verb: "Create",
    detail: "Pick a professionally structured template from the public catalog, then install it into your workspace.",
    visual: <TemplateLibraryFrame />,
  },
  {
    verb: "Customize",
    detail: "Add the client, services, pricing, and clauses. The builder writes a snapshot. It does not keep rereading the live template.",
    visual: <BuilderFrame />,
  },
  {
    verb: "Send",
    detail: "Issue the snapshot and invite the client through a hashed, expiring portal link. They are not added as a member.",
    visual: <InvitationFrame />,
  },
  {
    verb: "Sign",
    detail: "The client reviews the issued PDF, records consent, and signs. Evidence is stored against that snapshot.",
    visual: <PortalFrameMock />,
  },
  {
    verb: "Invoice and track payment",
    detail: "Issue an invoice from the same record. Record payments by hand. Outstanding balance is the issued total minus recorded amounts.",
    visual: (
      <div className="grid gap-4 lg:grid-cols-2">
        <InvoiceFrame />
        <PaymentHistoryFrame />
      </div>
    ),
  },
] as const;

export function HowItWorksPage({ workspaceHref }: { workspaceHref: string | null }) {
  return (
    <>
      <PageIntro
        title="From contract to payment, in five moves."
        lede="Vellum is a single workspace for the agreement, the signature, the invoice, and the payment record."
      />
      {STEPS.map((step, index) => (
        <section key={step.verb} className={index % 2 === 0 ? "border-t border-line" : "border-t border-line bg-paper-raised"}>
          <div className="mx-auto grid max-w-6xl gap-8 px-4 py-16 md:py-20 lg:grid-cols-[minmax(12rem,18rem)_minmax(0,1fr)]">
            <div>
              <p className="font-serif text-5xl tabular text-seal">{String(index + 1).padStart(2, "0")}</p>
              <h2 className="mt-3 font-serif text-3xl tracking-tight">{step.verb}</h2>
              <p className="mt-3 max-w-[36ch] text-ink-muted">{step.detail}</p>
            </div>
            <div className="min-w-0">{step.visual}</div>
          </div>
        </section>
      ))}
      <SectionShell tone="seal">
        <ClosingCta workspaceHref={workspaceHref} />
      </SectionShell>
    </>
  );
}
