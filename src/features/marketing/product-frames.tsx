import type { ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { DocumentPreview } from "@/features/contracts/components/document-preview";
import { catalogHeadings } from "@/features/marketing/catalog-view";
import { demoFilledTemplate, demoMarketingAgreement } from "@/features/marketing/demo-document";
import { listPopularLibraryTemplates, type LibraryKey } from "@/features/templates/library";

export function SampleNote({ children }: { children: ReactNode }) {
  return <p className="border-t border-line px-4 py-3 text-xs text-ink-muted">{children}</p>;
}

function FrameChrome({
  title,
  meta,
  children,
}: {
  title: string;
  meta?: string;
  children: ReactNode;
}) {
  return (
    <div className="overflow-hidden border border-line bg-paper-raised shadow-[var(--shadow-raised)]">
      <div className="flex h-11 items-center justify-between gap-3 border-b border-line px-3 text-sm">
        <p className="min-w-0 truncate">{title}</p>
        {meta ? <p className="shrink-0 text-xs text-ink-muted">{meta}</p> : null}
      </div>
      {children}
    </div>
  );
}

export function ContractDocumentFrame({
  compact = false,
  templateKey = "marketing-services",
}: {
  compact?: boolean;
  templateKey?: LibraryKey;
}) {
  const demo = demoFilledTemplate(templateKey);
  return (
    <div
      className={
        compact
          ? "marketing-doc-float max-h-52 overflow-hidden md:max-h-[28rem]"
          : "marketing-doc-float max-h-[36rem] overflow-hidden"
      }
    >
      <DocumentPreview
        title={demo.title}
        body={demo.body}
        brand={{
          organizationName: demo.organizationName,
          brandColor: demo.brandColor,
          logoDataUrl: null,
          contactLines: demo.contactLines,
          clientName: demo.clientName,
          clientCompany: demo.clientCompany,
        }}
      />
    </div>
  );
}

export function BuilderFrame() {
  return (
    <FrameChrome title="Contract builder" meta="Draft v1">
      <div className="grid lg:grid-cols-[minmax(0,1fr)_minmax(16rem,20rem)]">
        <div className="grid gap-4 p-4">
          <p className="font-serif text-lg">Marketing Services Agreement</p>
          <dl className="grid gap-3 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-ink-muted">Client</dt>
              <dd>Harbor & Co.</dd>
            </div>
            <div>
              <dt className="text-ink-muted">Currency</dt>
              <dd>USD</dd>
            </div>
          </dl>
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="bg-paper-sunken">
                <th className="border border-line px-2 py-1.5 font-medium">Service</th>
                <th className="border border-line px-2 py-1.5 font-medium">Total</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td className="border border-line px-2 py-1.5">Social media management</td>
                <td className="border border-line px-2 py-1.5 tabular">$1,500</td>
              </tr>
              <tr>
                <td className="border border-line px-2 py-1.5">Content creation</td>
                <td className="border border-line px-2 py-1.5 tabular">$1,000</td>
              </tr>
              <tr>
                <td className="border border-line px-2 py-1.5">SEO</td>
                <td className="border border-line px-2 py-1.5 tabular">$750</td>
              </tr>
            </tbody>
          </table>
          <p className="text-sm">
            <span className="text-ink-muted">Total. </span>
            <span className="tabular font-medium">$3,250</span>
          </p>
          <div className="flex flex-wrap gap-2">
            <span className="inline-flex h-10 items-center rounded-[var(--radius-md)] bg-seal px-3 text-sm font-medium text-paper-raised">
              Save draft
            </span>
            <span className="inline-flex h-10 items-center rounded-[var(--radius-md)] border border-line px-3 text-sm">
              Preview
            </span>
          </div>
        </div>
        <div className="hidden border-l border-line bg-paper-sunken p-3 lg:block">
          <p className="text-xs text-ink-muted">Live preview</p>
          <p className="mt-2 font-serif">Harbor & Co.</p>
          <p className="mt-1 text-sm text-ink-muted">The issued snapshot stays pinned after send.</p>
        </div>
      </div>
      <SampleNote>Sample builder layout from Vellum. Not a live workspace.</SampleNote>
    </FrameChrome>
  );
}

export function StatusStack() {
  return (
    <ul className="grid gap-2" aria-label="Sample workspace records">
      <li className="border border-line bg-paper-raised px-3 py-2">
        <p className="text-xs text-ink-muted">Contract</p>
        <p className="mt-1 flex flex-wrap items-center gap-2">
          <span>Marketing Services Agreement</span>
          <Badge tone="success">Signed</Badge>
        </p>
      </li>
      <li className="border border-line bg-paper-raised px-3 py-2">
        <p className="text-xs text-ink-muted">Invoice</p>
        <p className="mt-1 flex flex-wrap items-center gap-2">
          <span className="tabular">$3,250</span>
          <Badge tone="warning">Outstanding</Badge>
        </p>
      </li>
      <li className="border border-line bg-paper-raised px-3 py-2">
        <p className="text-xs text-ink-muted">Payment</p>
        <p className="mt-1 flex flex-wrap items-center gap-2">
          <span className="tabular">$1,500 received</span>
          <Badge tone="success">Recorded</Badge>
        </p>
      </li>
      <li className="border border-line bg-seal px-3 py-2 text-paper-raised">
        <p className="text-xs text-paper-raised/80">Balance</p>
        <p className="mt-1 font-serif text-xl tabular">$1,750</p>
      </li>
    </ul>
  );
}

export function InvitationFrame() {
  return (
    <FrameChrome title="Client invitation" meta="Expires in 7 days">
      <div className="grid gap-3 p-4">
        <p className="font-serif text-xl">Harbor & Co.</p>
        <p className="text-sm text-ink-muted">
          Elena Voss can review the issued snapshot from a private link. The client is not added as a workspace member.
        </p>
        <div className="flex flex-wrap gap-2">
          <Badge tone="seal">Invitation sent</Badge>
          <Badge>Hashed token</Badge>
        </div>
        <span className="inline-flex h-10 w-fit items-center rounded-[var(--radius-md)] bg-seal px-3 text-sm font-medium text-paper-raised">
          Copy portal link
        </span>
      </div>
      <SampleNote>Sample invitation chrome. Tokens are hashed in the product and never shown in emails as raw secrets.</SampleNote>
    </FrameChrome>
  );
}

export function PortalFrameMock() {
  return (
    <FrameChrome title="Northwind Studio" meta="Secure review">
      <div className="grid gap-3 p-4">
        <div>
          <p className="text-sm text-ink-muted">Issued snapshot v1</p>
          <p className="font-serif text-xl">Marketing Services Agreement</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Badge tone="seal">Ready for review</Badge>
          <Badge>Elena Voss</Badge>
        </div>
        <p className="text-sm text-ink-muted">
          The PDF is generated from the version that was issued. Later template or draft edits do not change it.
        </p>
        <div className="flex flex-wrap gap-2">
          <span className="inline-flex h-10 items-center rounded-[var(--radius-md)] border border-line px-3 text-sm">
            Download PDF
          </span>
          <span className="inline-flex h-10 items-center rounded-[var(--radius-md)] bg-seal px-3 text-sm font-medium text-paper-raised">
            Continue to signing
          </span>
        </div>
      </div>
      <SampleNote>Sample client portal. Signing records consent against the pinned snapshot.</SampleNote>
    </FrameChrome>
  );
}

export function InvoiceFrame() {
  return (
    <FrameChrome title="Invoice INV-1042" meta="Harbor & Co.">
      <div className="flex items-start justify-between gap-3 border-b border-line px-4 py-3">
        <div>
          <p className="text-xs text-ink-muted">Issued 12 Aug 2026</p>
          <p className="font-serif text-lg">Marketing services</p>
        </div>
        <Badge tone="warning">Partially paid</Badge>
      </div>
      <dl className="grid gap-3 p-4 text-sm sm:grid-cols-2">
        <div>
          <dt className="text-ink-muted">Terms</dt>
          <dd>Net 15</dd>
        </div>
        <div>
          <dt className="text-ink-muted">Currency</dt>
          <dd>USD</dd>
        </div>
        <div>
          <dt className="text-ink-muted">Total</dt>
          <dd className="tabular">$3,250.00</dd>
        </div>
        <div>
          <dt className="text-ink-muted">Recorded payments</dt>
          <dd className="tabular">$1,500.00</dd>
        </div>
        <div className="sm:col-span-2">
          <dt className="text-ink-muted">Outstanding</dt>
          <dd className="font-serif text-2xl tabular">$1,750.00</dd>
        </div>
      </dl>
      <SampleNote>Sample ledger. Vellum records payments you enter. It does not charge cards.</SampleNote>
    </FrameChrome>
  );
}

export function PaymentHistoryFrame() {
  const rows = [
    { date: "18 Aug 2026", method: "Bank transfer", amount: "$1,500.00", status: "Recorded" },
    { date: "12 Aug 2026", method: "Invoice issued", amount: "$3,250.00", status: "Outstanding" },
  ];
  return (
    <FrameChrome title="Payment history" meta="INV-1042">
      <ul>
        {rows.map((row) => (
          <li
            key={row.date + row.amount}
            className="flex flex-wrap items-baseline justify-between gap-2 border-b border-line px-4 py-3 last:border-b-0"
          >
            <div>
              <p>{row.method}</p>
              <p className="text-sm text-ink-muted">{row.date}</p>
            </div>
            <div className="text-right">
              <p className="tabular">{row.amount}</p>
              <Badge tone={row.status === "Recorded" ? "success" : "warning"}>{row.status}</Badge>
            </div>
          </li>
        ))}
      </ul>
      <SampleNote>Manual payment ledger. Outstanding is derived from recorded, non-reversed amounts.</SampleNote>
    </FrameChrome>
  );
}

export function ReceiptFrame() {
  return (
    <FrameChrome title="Receipt" meta="PAY-218">
      <div className="grid gap-3 p-4 text-sm">
        <p className="font-serif text-lg">Northwind Studio</p>
        <p className="text-ink-muted">Received from Harbor & Co.</p>
        <p className="font-serif text-3xl tabular">$1,500.00</p>
        <p>Applied to INV-1042. Bank transfer recorded 18 Aug 2026.</p>
      </div>
      <SampleNote>Receipts are generated from recorded payments, not from a card charge.</SampleNote>
    </FrameChrome>
  );
}

export function DashboardFrame() {
  const metrics = [
    { label: "Clients", value: "12" },
    { label: "Active contracts", value: "7" },
    { label: "Awaiting signature", value: "2" },
    { label: "Outstanding invoices", value: "$18,400" },
    { label: "Overdue invoices", value: "1" },
    { label: "Payments received", value: "$9,200" },
  ];
  return (
    <FrameChrome title="Dashboard">
      <ul className="grid gap-px bg-line sm:grid-cols-2 lg:grid-cols-3">
        {metrics.map((metric) => (
          <li key={metric.label} className="bg-paper-raised px-4 py-3">
            <p className="text-xs font-medium text-ink-muted">{metric.label}</p>
            <p className="mt-1 font-serif text-2xl tabular tracking-tight">{metric.value}</p>
          </li>
        ))}
      </ul>
      <SampleNote>Sample layout of workspace totals. Not live account data.</SampleNote>
    </FrameChrome>
  );
}

export function TeamFrame() {
  const rows = [
    { name: "Jonah Hale", role: "Owner", status: "Active" },
    { name: "Priya Raman", role: "Admin", status: "Active" },
    { name: "Chris Lang", role: "Member", status: "Invited" },
  ];
  return (
    <FrameChrome title="Team" meta="Roles and access">
      <ul>
        {rows.map((row) => (
          <li
            key={row.name}
            className="flex items-center justify-between gap-3 border-b border-line px-4 py-2.5 last:border-b-0"
          >
            <div>
              <p>{row.name}</p>
              <p className="text-sm text-ink-muted">{row.role}</p>
            </div>
            <Badge tone={row.status === "Invited" ? "warning" : "success"}>{row.status}</Badge>
          </li>
        ))}
      </ul>
      <SampleNote>Workspace membership, not HR or payroll.</SampleNote>
    </FrameChrome>
  );
}

export function ActivityFrame() {
  const items = [
    { headline: "Contract issued", meta: "Issued · Contract · Jonah Hale", time: "12 Aug 2026, 14:22 UTC" },
    { headline: "Signature completed", meta: "Completed · Contract · Elena Voss", time: "12 Aug 2026, 16:04 UTC" },
    { headline: "Payment recorded", meta: "Recorded · Payment · Priya Raman", time: "18 Aug 2026, 09:11 UTC" },
  ];
  return (
    <FrameChrome title="Activity">
      <ol>
        {items.map((item) => (
          <li key={item.headline} className="border-b border-line px-4 py-3 last:border-b-0">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <p className="font-medium">{item.headline}</p>
              <p className="text-xs tabular text-ink-muted">{item.time}</p>
            </div>
            <p className="mt-1 text-sm text-ink-muted">{item.meta}</p>
          </li>
        ))}
      </ol>
      <SampleNote>Append-only activity history. Sample events, not a live log.</SampleNote>
    </FrameChrome>
  );
}

export function NotificationsFrame() {
  const items = [
    { title: "Harbor & Co. viewed the agreement", detail: "Email sent separately. The record is already stored." },
    { title: "Payment recorded on INV-1042", detail: "Outstanding balance is now $1,750.00." },
  ];
  return (
    <FrameChrome title="Notifications">
      <ul>
        {items.map((item) => (
          <li key={item.title} className="border-b border-line px-4 py-3 last:border-b-0">
            <p className="font-medium">{item.title}</p>
            <p className="mt-1 text-sm text-ink-muted">{item.detail}</p>
          </li>
        ))}
      </ul>
      <SampleNote>Notices for the workspace. Email is asynchronous and idempotent.</SampleNote>
    </FrameChrome>
  );
}

export function TemplateLibraryFrame() {
  const popular = listPopularLibraryTemplates();
  return (
    <FrameChrome title="Template library" meta="Public catalog">
      <ul className="grid gap-px bg-line sm:grid-cols-2">
        {popular.map((template) => (
          <li key={template.key} className="bg-paper-raised px-4 py-3">
            <Badge tone="seal">{template.category}</Badge>
            <p className="mt-2 font-medium">{template.name}</p>
            <p className="mt-1 text-sm text-ink-muted">{catalogHeadings(template).slice(0, 3).join(", ")}</p>
          </li>
        ))}
      </ul>
      <SampleNote>Original catalog templates only. Organization copies stay private.</SampleNote>
    </FrameChrome>
  );
}

export function BrandingSettingsFrame() {
  return (
    <FrameChrome title="Organization branding">
      <div className="grid gap-4 p-4 text-sm">
        <div>
          <p className="text-ink-muted">Organization name</p>
          <p className="mt-1">Northwind Studio</p>
        </div>
        <div>
          <p className="text-ink-muted">Brand color</p>
          <p className="mt-1 flex items-center gap-2">
            <span className="size-6 border border-line" style={{ background: "#2A4638" }} aria-hidden="true" />
            <span className="tabular">#2A4638</span>
          </p>
        </div>
        <div>
          <p className="text-ink-muted">Logo</p>
          <p className="mt-1">PNG, JPEG, or WebP. Applied to future PDFs and the portal.</p>
        </div>
      </div>
      <SampleNote>Signed PDF bytes already stored are never rewritten.</SampleNote>
    </FrameChrome>
  );
}

export function BrandingCompare() {
  const demo = demoMarketingAgreement();
  return (
    <div className="grid gap-4 md:grid-cols-2">
      <div>
        <p className="mb-2 text-sm text-ink-muted">Without branding</p>
        <div className="max-h-[22rem] overflow-hidden">
          <DocumentPreview
            title={demo.title}
            body={demo.body}
            brand={{
              organizationName: "Your studio",
              brandColor: null,
              logoDataUrl: null,
              contactLines: [],
              clientName: demo.clientName,
              clientCompany: demo.clientCompany,
            }}
          />
        </div>
      </div>
      <div>
        <p className="mb-2 text-sm text-ink-muted">With organization branding</p>
        <div className="max-h-[22rem] overflow-hidden">
          <DocumentPreview
            title={demo.title}
            body={demo.body}
            brand={{
              organizationName: demo.organizationName,
              brandColor: demo.brandColor,
              logoDataUrl: null,
              contactLines: demo.contactLines,
              clientName: demo.clientName,
              clientCompany: demo.clientCompany,
            }}
          />
        </div>
      </div>
    </div>
  );
}
