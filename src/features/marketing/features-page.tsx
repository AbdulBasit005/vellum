import type { ReactNode } from "react";
import { FeatureBlock } from "@/features/marketing/feature-block";
import { ClosingCta } from "@/features/marketing/closing-cta";
import { PageIntro, SectionShell } from "@/features/marketing/page-intro";
import { marketingPaths } from "@/features/marketing/paths";
import {
  ActivityFrame,
  BrandingSettingsFrame,
  BuilderFrame,
  ContractDocumentFrame,
  DashboardFrame,
  InvitationFrame,
  InvoiceFrame,
  NotificationsFrame,
  PaymentHistoryFrame,
  PortalFrameMock,
  TemplateLibraryFrame,
  TeamFrame,
} from "@/features/marketing/product-frames";

export function FeaturesPage({ workspaceHref }: { workspaceHref: string | null }) {
  return (
    <>
      <PageIntro
        title="The contract-to-cash workspace."
        lede="Create professional agreements, collect signatures, send invoices, and record payments without switching tools."
      />

      <FeatureBlock
        title="Contracts built as structured records"
        body="Start from a published template version. The builder snapshots that version onto the contract and does not re-read the live template after create."
        benefits={[
          "Professional templates and custom clauses",
          "Services, pricing, and signature blocks",
          "PDF preview from the stored snapshot",
        ]}
        visual={
          <div className="grid gap-4">
            <BuilderFrame />
            <ContractDocumentFrame compact />
          </div>
        }
        cta={{ href: marketingPaths.templates, label: "Explore templates" }}
      />

      <FeatureBlock
        invert
        title="Signatures tied to the issued snapshot"
        body="Clients review the version you issued, then record typed consent and evidence. Later draft edits do not rewrite that document."
        benefits={[
          "Issued snapshot stays pinned",
          "Consent and evidence stored with the signature",
          "Signed PDF bytes are not regenerated",
        ]}
        visual={<PortalFrameMock />}
        cta={{ href: marketingPaths.howItWorks, label: "See how it works" }}
      />

      <FeatureBlock
        title="A client portal that does not create members"
        body="Send a hashed, expiring invitation. The client opens the issued snapshot, downloads the PDF, and signs. They never become an organization member."
        benefits={[
          "Private invitation link",
          "Branded portal chrome for future renders",
          "No client login as a teammate",
        ]}
        visual={<InvitationFrame />}
        cta={{ href: marketingPaths.security, label: "Read portal security" }}
      />

      <FullBleed
        title="Invoices that stay honest after issue"
        body="Issued invoices store an immutable snapshot. Tax is a field you set. Outstanding, partial, and paid state come from recorded payments."
      >
        <div className="grid gap-4 lg:grid-cols-2">
          <InvoiceFrame />
          <PaymentHistoryFrame />
        </div>
      </FullBleed>

      <FeatureBlock
        title="Payments as a ledger, not a gateway"
        body="Record bank transfers, checks, cash, or other amounts against an invoice. Vellum does not charge cards or connect to a bank."
        benefits={[
          "Partial payments and outstanding balances",
          "Payment history on the invoice",
          "Receipts from recorded amounts",
        ]}
        visual={<PaymentHistoryFrame />}
        cta={{ href: marketingPaths.pricing, label: "See what's included" }}
      />

      <FeatureBlock
        invert
        title="A template library you can actually start from"
        body="Install original catalog templates into your organization. Catalog updates do not mutate installed copies or existing contracts."
        benefits={[
          "Marketing, technology, creative, consulting, and professional services",
          "Structured clauses and variables",
          "Not legal advice, and not written for one jurisdiction",
        ]}
        visual={<TemplateLibraryFrame />}
        cta={{ href: marketingPaths.templates, label: "Browse all templates" }}
      />

      <FeatureBlock
        title="Branding that applies going forward"
        body="Logo, brand color, and company details appear on future PDFs and the client portal. Documents already signed keep the bytes that were stored."
        benefits={["Logo and brand color", "Company details on documents", "Branded invoices, receipts, and portal"]}
        visual={<BrandingSettingsFrame />}
        cta={{ href: marketingPaths.about, label: "Read the product philosophy" }}
      />

      <FeatureBlock
        invert
        title="Team access without calling it HR"
        body="Invite teammates, change roles, and revoke membership. Protected actions check live membership. This is workspace access, not employees or payroll."
        benefits={["Invites with hashed, expiring tokens", "Role changes are audited", "Active and revoked membership"]}
        visual={<TeamFrame />}
        cta={{ href: workspaceHref ?? "/sign-up", label: workspaceHref ? "Open workspace" : "Get started" }}
      />

      <FullBleed
        title="Activity, notices, and a command center"
        body="The audit log is append-only. Notifications tell people what happened. The dashboard aggregates the same records. None of these rewrite contracts or invoices."
      >
        <div className="grid gap-4 lg:grid-cols-2">
          <ActivityFrame />
          <NotificationsFrame />
        </div>
        <div className="mt-4">
          <DashboardFrame />
        </div>
      </FullBleed>

      <SectionShell tone="seal">
        <ClosingCta workspaceHref={workspaceHref} />
      </SectionShell>
    </>
  );
}

function FullBleed({ title, body, children }: { title: string; body: string; children: ReactNode }) {
  return (
    <section className="border-t border-line bg-paper-sunken">
      <div className="mx-auto max-w-6xl px-4 py-16 md:py-20">
        <h2 className="max-w-xl font-serif text-3xl tracking-tight md:text-4xl">{title}</h2>
        <p className="mt-4 max-w-[58ch] text-ink-muted">{body}</p>
        <div className="mt-8">{children}</div>
      </div>
    </section>
  );
}
