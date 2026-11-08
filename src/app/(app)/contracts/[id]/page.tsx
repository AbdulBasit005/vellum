import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { PermissionDenied } from "@/components/permission-denied";
import {
  CancelContractButton,
  CompleteContractButton,
  IssueVersionButton,
  ReviseVersionButton,
} from "@/features/contracts/components/contract-actions";
import { ContractDocumentLinks } from "@/features/documents/components/document-links";
import { ContractPortalPanel } from "@/features/portal/components/contract-portal-panel";
import { listSigningRequestsForContract } from "@/features/portal/service";
import { getLatestSignedDocumentForOrg } from "@/features/signatures/service";
import { getContractDetailForOrg, listContractActivity } from "@/features/contracts/service";
import { SaveContractAsTemplateForm } from "@/features/contracts/components/save-as-template-form";
import { db } from "@/lib/db";
import { contractStatusLabel, contractStatusTone } from "@/features/contracts/status";
import { formatDate, formatMoney } from "@/lib/format";
import { hasPermission } from "@/lib/permissions";
import { requireOrganization } from "@/server/session";
import { emailDeliversToInbox } from "@/server/email";
import { cn } from "@/lib/cn";

export const metadata: Metadata = { title: "Contract" };

const tabs = [
  { id: "overview", label: "Overview" },
  { id: "parties", label: "Parties" },
  { id: "financials", label: "Financials" },
  { id: "timeline", label: "Timeline" },
  { id: "versions", label: "Versions" },
  { id: "portal", label: "Client portal" },
  { id: "activity", label: "Activity" },
] as const;

type Tab = (typeof tabs)[number]["id"];

export default async function ContractDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ tab?: string }>;
}) {
  const context = await requireOrganization();
  if (!hasPermission(context.role, "contracts:read")) {
    return <PermissionDenied />;
  }

  const { id } = await params;
  const { tab: rawTab } = await searchParams;
  const tab = tabs.some((item) => item.id === rawTab) ? (rawTab as Tab) : "overview";
  const canWrite = hasPermission(context.role, "contracts:write");
  const canSend = hasPermission(context.role, "contracts:send");

  const contract = await getContractDetailForOrg(db, {
    organizationId: context.organizationId,
    contractId: id,
  });
  if (!contract) {
    notFound();
  }

  const current = contract.versions.find((version) => version.version === contract.currentVersion);
  const signedDocument = await getLatestSignedDocumentForOrg(db, {
    organizationId: context.organizationId,
    contractId: id,
  });
  const invitations =
    tab === "portal"
      ? await listSigningRequestsForContract(db, {
          organizationId: context.organizationId,
          contractId: id,
        })
      : [];
  const activity =
    tab === "activity"
      ? await listContractActivity(db, {
          organizationId: context.organizationId,
          contractId: id,
        })
      : [];

  return (
    <div className="grid gap-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm text-ink-muted">
            <Link href="/contracts" className="hover:underline">
              Contracts
            </Link>
            <span aria-hidden="true"> / </span>
            <span className="break-words">{contract.title}</span>
          </p>
          <h2 className="mt-1 break-words font-serif text-2xl text-pretty">{contract.title}</h2>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <Badge tone={contractStatusTone(contract.status)}>
              {contractStatusLabel(contract.status)}
            </Badge>
            {contract.signedAt ? <Badge tone="success">Signed</Badge> : null}
            <span className="text-sm text-ink-muted">v{contract.currentVersion}</span>
            {current?.templateVersion != null ? (
              <span className="text-sm text-ink-muted">Template v{current.templateVersion}</span>
            ) : null}
            {contract.client ? (
              <Link href={`/clients/${contract.client.id}`} className="text-sm text-seal hover:underline">
                {contract.client.name}
              </Link>
            ) : null}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <ContractDocumentLinks
            contractId={contract.id}
            version={contract.currentVersion}
            signed={Boolean(signedDocument)}
          />
          {canWrite && contract.status === "DRAFT" ? (
            <>
              <Link
                href={`/contracts/${contract.id}/edit`}
                className="inline-flex h-10 shrink-0 items-center rounded-[var(--radius-md)] border border-line bg-paper-raised px-3 text-sm font-medium hover:border-line-strong"
              >
                Edit draft
              </Link>
              <IssueVersionButton contractId={contract.id} />
              <CancelContractButton contractId={contract.id} />
            </>
          ) : null}
          {canSend && contract.status === "ACTIVE" ? (
            <Link
              href={`/contracts/${contract.id}?tab=portal`}
              className="inline-flex h-10 shrink-0 items-center rounded-[var(--radius-md)] border border-line bg-paper-raised px-3 text-sm font-medium hover:border-line-strong"
            >
              Send to client
            </Link>
          ) : null}
          {canWrite && contract.status === "ACTIVE" ? (
            <>
              <ReviseVersionButton contractId={contract.id} />
              <CompleteContractButton contractId={contract.id} />
              <CancelContractButton contractId={contract.id} />
            </>
          ) : null}
        </div>
      </div>

      <nav className="flex flex-wrap gap-1 border-b border-line" aria-label="Contract sections">
        {tabs.map((item) => (
          <Link
            key={item.id}
            href={`/contracts/${contract.id}?tab=${item.id}`}
            aria-current={tab === item.id ? "page" : undefined}
            className={cn(
              "-mb-px border-b-2 px-3 py-2 text-sm",
              tab === item.id ? "border-seal text-seal" : "border-transparent text-ink-muted hover:text-ink",
            )}
          >
            {item.label}
          </Link>
        ))}
      </nav>

      {tab === "overview" ? (
        <div className="grid gap-4">
          <Overview
            contract={contract}
            body={current?.body ?? ""}
            organizationName={context.organizationName}
          />
          {current?.builderJson && hasPermission(context.role, "templates:write") ? (
            <SaveContractAsTemplateForm contractId={contract.id} defaultName={contract.title} />
          ) : null}
        </div>
      ) : null}
      {tab === "parties" ? (
        <Parties contract={contract} organizationName={context.organizationName} current={current} />
      ) : null}
      {tab === "financials" ? <Financials contract={contract} /> : null}
      {tab === "timeline" ? <Timeline contract={contract} /> : null}
      {tab === "versions" ? (
        <Versions
          contractId={contract.id}
          versions={contract.versions}
          currentVersion={contract.currentVersion}
        />
      ) : null}
      {tab === "portal" ? (
        contract.status === "ACTIVE" ? (
          <ContractPortalPanel
            contractId={contract.id}
            canSend={canSend}
            defaultName={contract.client?.name ?? ""}
            defaultEmail={contract.client?.email ?? ""}
            invitations={invitations ?? []}
            deliversToInbox={emailDeliversToInbox()}
          />
        ) : (
          <EmptyState
            title="Issue the contract first"
            description="The client portal opens an issued snapshot. Drafts cannot be sent."
          />
        )
      ) : null}
      {tab === "activity" ? <Activity items={activity ?? []} /> : null}
    </div>
  );
}

function Overview({
  contract,
  body,
  organizationName,
}: {
  organizationName: string;
  body: string;
  contract: {
    title: string;
    description: string | null;
    status: string;
    currentVersion: number;
    startDate: Date | null;
    endDate: Date | null;
    createdAt: Date;
    client: { name: string } | null;
  };
}) {
  return (
    <dl className="grid gap-3 border border-line bg-paper-raised p-4 text-sm md:grid-cols-2">
      <Item label="Title" value={contract.title} />
      <Item label="Client" value={contract.client?.name} />
      <Item label="Organization" value={organizationName} />
      <Item label="Version" value={`v${contract.currentVersion}`} />
      <Item label="Start" value={contract.startDate ? formatDate(contract.startDate) : null} />
      <Item label="End" value={contract.endDate ? formatDate(contract.endDate) : null} />
      <div className="md:col-span-2">
        <dt className="text-ink-muted">Description</dt>
        <dd className="mt-1 whitespace-pre-wrap">{contract.description || "—"}</dd>
      </div>
      <div className="md:col-span-2">
        <dt className="text-ink-muted">Agreement notes</dt>
        <dd className="mt-1 whitespace-pre-wrap">{body || "—"}</dd>
      </div>
      <Item label="Created" value={formatDate(contract.createdAt)} />
    </dl>
  );
}

function Parties({
  organizationName,
  contract,
  current,
}: {
  organizationName: string;
  current?: { organizationName: string; clientName: string; clientCompany: string | null } | undefined;
  contract: {
    client: {
      name: string;
      company: string | null;
      email: string | null;
      phone: string | null;
      addressLine1: string | null;
      addressLine2: string | null;
      city: string | null;
      region: string | null;
      postalCode: string | null;
      country: string | null;
    } | null;
  };
}) {
  const address = contract.client
    ? [
        contract.client.addressLine1,
        contract.client.addressLine2,
        [contract.client.city, contract.client.region, contract.client.postalCode].filter(Boolean).join(", "),
        contract.client.country,
      ].filter(Boolean)
    : [];

  return (
    <div className="grid gap-3 md:grid-cols-2">
      <section className="border border-line bg-paper-raised p-4">
        <h3 className="font-serif text-lg">Provider</h3>
        <p className="mt-2 text-sm">{current?.organizationName || organizationName}</p>
        <p className="mt-1 text-sm text-ink-muted">This organization</p>
      </section>
      <section className="border border-line bg-paper-raised p-4">
        <h3 className="font-serif text-lg">Client</h3>
        {contract.client ? (
          <dl className="mt-2 grid gap-2 text-sm">
            <Item label="Name" value={contract.client.name} />
            <Item label="Company" value={contract.client.company} />
            <Item label="Email" value={contract.client.email} />
            <Item label="Phone" value={contract.client.phone} />
            <div>
              <dt className="text-ink-muted">Address</dt>
              <dd className="mt-1">{address.length ? address.map((line) => <p key={line}>{line}</p>) : "—"}</dd>
            </div>
          </dl>
        ) : (
          <p className="mt-2 text-sm text-ink-muted">{current?.clientName ?? "No client on this contract."}</p>
        )}
      </section>
    </div>
  );
}

function Financials({
  contract,
}: {
  contract: {
    valueCents: number | null;
    currency: string;
    paymentTerms: string | null;
  };
}) {
  return (
    <dl className="grid gap-3 border border-line bg-paper-raised p-4 text-sm md:grid-cols-2">
      <Item label="Value" value={formatMoney(contract.valueCents, contract.currency)} />
      <Item label="Currency" value={contract.currency} />
      <div className="md:col-span-2">
        <dt className="text-ink-muted">Payment terms</dt>
        <dd className="mt-1 whitespace-pre-wrap">{contract.paymentTerms || "—"}</dd>
      </div>
    </dl>
  );
}

function Timeline({
  contract,
}: {
  contract: {
    createdAt: Date;
    issuedAt: Date | null;
    completedAt: Date | null;
    cancelledAt: Date | null;
    startDate: Date | null;
    endDate: Date | null;
    signedAt: Date | null;
  };
}) {
  const events = [
    { label: "Created", at: contract.createdAt },
    { label: "Term starts", at: contract.startDate },
    { label: "Issued", at: contract.issuedAt },
    { label: "Term ends", at: contract.endDate },
    { label: "Completed", at: contract.completedAt },
    { label: "Cancelled", at: contract.cancelledAt },
  ].filter((event) => event.at);

  if (events.length === 0) {
    return <EmptyState title="No timeline yet" description="Dates appear here as the contract moves through its lifecycle." />;
  }

  return (
    <ol className="grid gap-2">
      {events.map((event) => (
        <li key={event.label} className="border border-line bg-paper-raised px-3 py-2 text-sm">
          <p className="font-medium">{event.label}</p>
          <p className="text-ink-muted">{formatDate(event.at!)}</p>
        </li>
      ))}
    </ol>
  );
}

function Versions({
  contractId,
  currentVersion,
  versions,
}: {
  contractId: string;
  currentVersion: number;
  versions: Array<{
    id: string;
    version: number;
    title: string;
    generatedAt: Date;
    isImmutable: boolean;
    isSignedSnapshot: boolean;
    valueCents: number | null;
    currency: string;
  }>;
}) {
  if (versions.length === 0) {
    return (
      <EmptyState
        title="No versions yet"
        description="Each issued snapshot is kept. Drafts update the current version in place."
      />
    );
  }

  return (
    <ul className="grid gap-2">
      {versions.map((version) => (
        <li key={version.id} className="border border-line bg-paper-raised px-3 py-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-medium">
              Version {version.version}
              {version.version === currentVersion ? (
                <Badge tone="seal" className="ml-2">
                  Current
                </Badge>
              ) : null}
              {version.isImmutable ? (
                <Badge className="ml-2">Immutable</Badge>
              ) : (
                <Badge tone="warning" className="ml-2">
                  Editable draft
                </Badge>
              )}
            </p>
            <p className="text-sm text-ink-muted">{formatDate(version.generatedAt)}</p>
          </div>
          <p className="mt-1 text-sm text-ink-muted">
            {version.title}
            {version.valueCents != null ? ` · ${formatMoney(version.valueCents, version.currency)}` : ""}
          </p>
          <div className="mt-2">
            <ContractDocumentLinks contractId={contractId} version={version.version} compact />
          </div>
        </li>
      ))}
    </ul>
  );
}

function Activity({
  items,
}: {
  items: Array<{
    id: string;
    action: string;
    createdAt: Date;
    actor: { name: string } | null;
  }>;
}) {
  if (items.length === 0) {
    return (
      <EmptyState title="No activity yet" description="Creates, edits, issues, and version changes will appear here." />
    );
  }

  return (
    <ol className="grid gap-2">
      {items.map((item) => (
        <li key={item.id} className="border border-line bg-paper-raised px-3 py-2 text-sm">
          <p className="font-medium">{labelForAction(item.action)}</p>
          <p className="text-ink-muted">
            {item.actor?.name ?? "System"} · {formatDate(item.createdAt)}
          </p>
        </li>
      ))}
    </ol>
  );
}

function Item({ label, value }: { label: string; value: string | null | undefined }) {
  return (
    <div>
      <dt className="text-ink-muted">{label}</dt>
      <dd className="mt-1">{value || "—"}</dd>
    </div>
  );
}

function labelForAction(action: string) {
  switch (action) {
    case "contract.created":
      return "Contract created";
    case "contract.edited":
      return "Draft edited";
    case "contract.issued":
      return "Version issued";
    case "contract.version_created":
      return "New version created";
    case "contract.completed":
      return "Contract completed";
    case "contract.cancelled":
      return "Contract cancelled";
    case "contract.pdf_downloaded":
      return "PDF downloaded";
    case "signing_request.created":
      return "Client portal invitation created";
    case "signing_request.sent":
      return "Client portal invitation sent";
    case "signing_request.viewed":
      return "Client viewed the invitation";
    case "signing_request.expired":
      return "Client portal invitation expired";
    case "signing_request.consented":
      return "Client consented to sign";
    case "signature.started":
      return "Signature started";
    case "signature.completed":
      return "Signature completed";
    case "contract.signed_pdf_downloaded":
      return "Signed PDF downloaded";
    case "signing_request.revoked":
      return "Client portal invitation revoked";
    case "signing_request.accepted":
      return "Client accepted the agreement";
    case "signing_request.declined":
      return "Client declined the agreement";
    case "signing_request.pdf_downloaded":
      return "Client downloaded the PDF";
    default:
      return action;
  }
}
