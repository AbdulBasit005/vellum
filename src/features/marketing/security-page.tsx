import { ClosingCta } from "@/features/marketing/closing-cta";
import { PageIntro, SectionShell } from "@/features/marketing/page-intro";
import { ActivityFrame, InvitationFrame, PortalFrameMock } from "@/features/marketing/product-frames";

const SECTIONS = [
  {
    title: "Data isolation",
    body: "Every client, contract, invoice, payment, document, and audit event belongs to one organization. Queries for org-owned data check membership in that organization. Client-provided organization IDs are not trusted.",
  },
  {
    title: "Authentication",
    body: "People sign in with their account. Sessions are the source of truth for the current user and organization. Auth endpoints are rate-limited.",
  },
  {
    title: "Authorization",
    body: "Protected operations check live membership and role on the server. Loading another organization's contract by ID fails closed.",
  },
  {
    title: "Signed documents",
    body: "A signed PDF is stored as bytes with a SHA-256 identity. Branding and template edits apply to future renders. Stored signed bytes are not rewritten.",
  },
  {
    title: "Audit trail",
    body: "Important actions append an activity event. The application does not edit those events after write.",
  },
  {
    title: "Backups",
    body: "On-demand backups dump PostgreSQL and copy the upload tree together. Restore verification checks signed-PDF hashes, snapshots, payments, audit, uploads, and tenant isolation. Point-in-time recovery is not claimed for local Compose.",
  },
  {
    title: "Production infrastructure",
    body: "PostgreSQL is the database. Rate-limit storage can use Redis when REDIS_URL is set, otherwise an in-memory store. Health checks exist for operators. This page does not claim SOC 2, GDPR certification, HIPAA, or PCI.",
  },
  {
    title: "Client portal security",
    body: "Portal invitations use hashed, expiring tokens. Portal-token endpoints are rate-limited. Clients receive email only and are never treated as organization members. Raw tokens are not placed in notification payloads.",
  },
] as const;

export function SecurityPage({ workspaceHref }: { workspaceHref: string | null }) {
  return (
    <>
      <PageIntro
        title="Built around records you can inspect."
        lede="Security practices evolve as Vellum grows. What follows is what the product actually does today, not a certification list."
      />

      <SectionShell>
        <ol className="grid gap-px overflow-hidden border border-line bg-line md:grid-cols-2">
          {SECTIONS.map((item, index) => (
            <li key={item.title} className="bg-paper-raised px-5 py-5">
              <p className="font-mono text-xs tabular text-ink-faint">{String(index + 1).padStart(2, "0")}</p>
              <h2 className="mt-2 font-serif text-2xl">{item.title}</h2>
              <p className="mt-2 text-sm text-ink-muted">{item.body}</p>
            </li>
          ))}
        </ol>
      </SectionShell>

      <SectionShell tone="raised">
        <h2 className="font-serif text-3xl tracking-tight">What signing actually records</h2>
        <p className="mt-3 max-w-[58ch] text-ink-muted">
          The portal opens an issued snapshot. Consent, identity details, document hashes, and timestamps are stored as
          evidence. That is a technical record. It is not a claim that a signature is legally binding in every
          jurisdiction.
        </p>
        <div className="mt-8 grid gap-4 lg:grid-cols-2">
          <InvitationFrame />
          <PortalFrameMock />
        </div>
      </SectionShell>

      <SectionShell>
        <h2 className="font-serif text-3xl tracking-tight">Activity stays append-only</h2>
        <p className="mt-3 max-w-[58ch] text-ink-muted">
          Create, send, view, sign, invoice, pay, invite, and role changes are written to the organization activity
          history. Sensitive secrets are not shown in that timeline.
        </p>
        <div className="mt-8 max-w-3xl">
          <ActivityFrame />
        </div>
      </SectionShell>

      <SectionShell tone="seal">
        <ClosingCta workspaceHref={workspaceHref} />
      </SectionShell>
    </>
  );
}
