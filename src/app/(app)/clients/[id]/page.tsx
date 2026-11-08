import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { PermissionDenied } from "@/components/permission-denied";
import {
  AddContactForm,
  AddNoteForm,
  UploadDocumentForm,
} from "@/features/clients/components/detail-forms";
import { getClientDetailForOrg, listClientActivity } from "@/features/clients/service";
import { listContracts } from "@/features/contracts/service";
import { contractStatusLabel, contractStatusTone } from "@/features/contracts/status";
import { listInvoices } from "@/features/invoices/service";
import { invoiceStatusLabel, invoiceStatusTone } from "@/features/invoices/status";
import { listQuotations } from "@/features/quotations/service";
import { quotationStatusLabel, quotationStatusTone } from "@/features/quotations/status";
import { db } from "@/lib/db";
import { formatBytes, formatDate, formatMoney } from "@/lib/format";
import { hasPermission } from "@/lib/permissions";
import { requireOrganization } from "@/server/session";
import { cn } from "@/lib/cn";

export const metadata: Metadata = { title: "Client" };

const tabs = [
  { id: "overview", label: "Overview" },
  { id: "contracts", label: "Contracts" },
  { id: "invoices", label: "Invoices" },
  { id: "quotations", label: "Quotations" },
  { id: "contacts", label: "Contacts" },
  { id: "notes", label: "Notes" },
  { id: "documents", label: "Documents" },
  { id: "activity", label: "Activity" },
] as const;

type Tab = (typeof tabs)[number]["id"];

export default async function ClientDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ tab?: string }>;
}) {
  const context = await requireOrganization();
  if (!hasPermission(context.role, "clients:read")) {
    return <PermissionDenied />;
  }

  const { id } = await params;
  const { tab: rawTab } = await searchParams;
  const tab = tabs.some((item) => item.id === rawTab) ? (rawTab as Tab) : "overview";
  const canWrite = hasPermission(context.role, "clients:write");

  const client = await getClientDetailForOrg(db, {
    organizationId: context.organizationId,
    clientId: id,
  });
  if (!client) {
    notFound();
  }

  const clientContracts =
    tab === "contracts"
      ? await listContracts(db, {
          organizationId: context.organizationId,
          clientId: id,
          page: 1,
        })
      : null;

  const clientInvoices =
    tab === "invoices" && hasPermission(context.role, "invoices:read")
      ? await listInvoices(db, {
          organizationId: context.organizationId,
          clientId: id,
          page: 1,
        })
      : null;

  const clientQuotations =
    tab === "quotations" && hasPermission(context.role, "quotations:read")
      ? await listQuotations(db, {
          organizationId: context.organizationId,
          clientId: id,
          page: 1,
        })
      : null;

  const activity =
    tab === "activity"
      ? await listClientActivity(db, {
          organizationId: context.organizationId,
          clientId: id,
        })
      : [];

  return (
    <div className="grid gap-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm text-ink-muted">
            <Link href="/clients" className="hover:underline">
              Clients
            </Link>
            <span aria-hidden="true"> / </span>
            <span className="break-words">{client.name}</span>
          </p>
          <h2 className="mt-1 break-words font-serif text-2xl text-pretty">{client.name}</h2>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <Badge tone={client.status === "ACTIVE" ? "seal" : "neutral"}>
              {client.status === "ACTIVE" ? "Active" : "Archived"}
            </Badge>
            {client.company ? <span className="text-sm text-ink-muted">{client.company}</span> : null}
          </div>
        </div>
        {canWrite ? (
          <Link
            href={`/clients/${client.id}/edit`}
            className="inline-flex h-10 shrink-0 items-center rounded-[var(--radius-md)] border border-line bg-paper-raised px-3 text-sm font-medium hover:border-line-strong"
          >
            Edit client
          </Link>
        ) : null}
      </div>

      <nav className="flex flex-wrap gap-1 border-b border-line" aria-label="Client sections">
        {tabs.map((item) => (
          <Link
            key={item.id}
            href={`/clients/${client.id}?tab=${item.id}`}
            aria-current={tab === item.id ? "page" : undefined}
            className={cn(
              "-mb-px border-b-2 px-3 py-2 text-sm",
              tab === item.id
                ? "border-seal text-seal"
                : "border-transparent text-ink-muted hover:text-ink",
            )}
          >
            {item.label}
          </Link>
        ))}
      </nav>

      {tab === "overview" ? <Overview client={client} /> : null}
      {tab === "contracts" ? (
        <ClientContracts
          canWrite={hasPermission(context.role, "contracts:write")}
          result={clientContracts}
        />
      ) : null}
      {tab === "invoices" ? (
        hasPermission(context.role, "invoices:read") ? (
          <ClientInvoices
            clientId={client.id}
            canWrite={hasPermission(context.role, "invoices:write")}
            result={clientInvoices}
          />
        ) : (
          <PermissionDenied title="You cannot view invoices" />
        )
      ) : null}
      {tab === "quotations" ? (
        hasPermission(context.role, "quotations:read") ? (
          <ClientQuotations
            clientId={client.id}
            canWrite={hasPermission(context.role, "quotations:write")}
            result={clientQuotations}
          />
        ) : (
          <PermissionDenied title="You cannot view quotations" />
        )
      ) : null}
      {tab === "contacts" ? (
        <Contacts clientId={client.id} contacts={client.contacts} canWrite={canWrite} />
      ) : null}
      {tab === "notes" ? (
        <Notes clientId={client.id} notes={client.clientNotes} canWrite={canWrite} />
      ) : null}
      {tab === "documents" ? (
        <Documents clientId={client.id} documents={client.documents} canWrite={canWrite} />
      ) : null}
      {tab === "activity" ? <Activity items={activity ?? []} /> : null}
    </div>
  );
}

function Overview({
  client,
}: {
  client: {
    email: string | null;
    phone: string | null;
    addressLine1: string | null;
    addressLine2: string | null;
    city: string | null;
    region: string | null;
    postalCode: string | null;
    country: string | null;
    notes: string | null;
    createdAt: Date;
  };
}) {
  const address = [
    client.addressLine1,
    client.addressLine2,
    [client.city, client.region, client.postalCode].filter(Boolean).join(", "),
    client.country,
  ].filter(Boolean);

  return (
    <dl className="grid gap-3 border border-line bg-paper-raised p-4 text-sm md:grid-cols-2">
      <Item label="Email" value={client.email} />
      <Item label="Phone" value={client.phone} />
      <div className="md:col-span-2">
        <dt className="text-ink-muted">Address</dt>
        <dd className="mt-1">{address.length ? address.map((line) => <p key={line}>{line}</p>) : "—"}</dd>
      </div>
      <div className="md:col-span-2">
        <dt className="text-ink-muted">Internal notes</dt>
        <dd className="mt-1 whitespace-pre-wrap">{client.notes || "—"}</dd>
      </div>
      <Item label="Created" value={formatDate(client.createdAt)} />
    </dl>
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

function ClientContracts({
  canWrite,
  result,
}: {
  canWrite: boolean;
  result: {
    items: Array<{
      id: string;
      title: string;
      status: string;
      valueCents: number | null;
      currency: string;
      updatedAt: Date;
    }>;
    total: number;
  } | null;
}) {
  const items = result?.items ?? [];
  if (items.length === 0) {
    return (
      <EmptyState
        title="No contracts yet"
        description="Draft an agreement for this client from Contracts."
        action={
          canWrite ? (
            <Link
              href="/contracts/new"
              className="inline-flex h-10 items-center rounded-[var(--radius-md)] bg-seal px-3 text-sm font-medium text-paper-raised hover:bg-seal-hover"
            >
              Create contract
            </Link>
          ) : null
        }
      />
    );
  }

  return (
    <ul className="grid gap-2">
      {items.map((contract) => (
        <li key={contract.id} className="flex flex-wrap items-center justify-between gap-3 border border-line bg-paper-raised px-3 py-2">
          <div className="min-w-0">
            <Link href={`/contracts/${contract.id}`} className="font-medium text-seal hover:underline">
              {contract.title}
            </Link>
            <p className="text-xs text-ink-muted">
              {formatMoney(contract.valueCents, contract.currency)} · {formatDate(contract.updatedAt)}
            </p>
          </div>
          <Badge tone={contractStatusTone(contract.status)}>{contractStatusLabel(contract.status)}</Badge>
        </li>
      ))}
      {canWrite ? (
        <li>
          <Link href={`/contracts/new`} className="text-sm text-seal hover:underline">
            Create another contract
          </Link>
        </li>
      ) : null}
    </ul>
  );
}

function ClientInvoices({
  clientId,
  canWrite,
  result,
}: {
  clientId: string;
  canWrite: boolean;
  result: {
    items: Array<{
      id: string;
      number: string;
      displayStatus: string;
      totalCents: number;
      currency: string;
      dueAt: Date | null;
    }>;
    total: number;
  } | null;
}) {
  const items = result?.items ?? [];
  if (items.length === 0) {
    return (
      <EmptyState
        title="No invoices yet"
        description="Create an invoice for this client from Invoices."
        action={
          canWrite ? (
            <Link
              href={`/invoices/new?clientId=${encodeURIComponent(clientId)}`}
              className="inline-flex h-10 items-center rounded-[var(--radius-md)] bg-seal px-3 text-sm font-medium text-paper-raised hover:bg-seal-hover"
            >
              Create invoice
            </Link>
          ) : null
        }
      />
    );
  }

  return (
    <ul className="grid gap-2">
      {items.map((invoice) => (
        <li key={invoice.id} className="flex flex-wrap items-center justify-between gap-3 border border-line bg-paper-raised px-3 py-2">
          <div className="min-w-0">
            <Link href={`/invoices/${invoice.id}`} className="font-medium text-seal hover:underline">
              {invoice.number}
            </Link>
            <p className="text-xs text-ink-muted">
              {formatMoney(invoice.totalCents, invoice.currency)}
              {invoice.dueAt ? ` · due ${formatDate(invoice.dueAt)}` : ""}
            </p>
          </div>
          <Badge tone={invoiceStatusTone(invoice.displayStatus)}>
            {invoiceStatusLabel(invoice.displayStatus)}
          </Badge>
        </li>
      ))}
      {canWrite ? (
        <li>
          <Link
            href={`/invoices/new?clientId=${encodeURIComponent(clientId)}`}
            className="text-sm text-seal hover:underline"
          >
            Create another invoice
          </Link>
        </li>
      ) : null}
    </ul>
  );
}

function ClientQuotations({
  clientId,
  canWrite,
  result,
}: {
  clientId: string;
  canWrite: boolean;
  result: {
    items: Array<{
      id: string;
      number: string;
      title: string;
      status: string;
      totalCents: number;
      currency: string;
      validUntil: Date | null;
    }>;
    total: number;
  } | null;
}) {
  const items = result?.items ?? [];
  if (items.length === 0) {
    return (
      <EmptyState
        title="No quotations yet"
        description="Create a quotation for this client from Quotations."
        action={
          canWrite ? (
            <Link
              href={`/quotations/new?clientId=${encodeURIComponent(clientId)}`}
              className="inline-flex h-10 items-center rounded-[var(--radius-md)] bg-seal px-3 text-sm font-medium text-paper-raised hover:bg-seal-hover"
            >
              Create Quotation
            </Link>
          ) : null
        }
      />
    );
  }

  return (
    <ul className="grid gap-2">
      {items.map((quotation) => (
        <li
          key={quotation.id}
          className="flex flex-wrap items-center justify-between gap-3 border border-line bg-paper-raised px-3 py-2"
        >
          <div className="min-w-0">
            <Link href={`/quotations/${quotation.id}`} className="font-medium text-seal hover:underline">
              {quotation.number}
            </Link>
            <p className="text-xs text-ink-muted">
              {quotation.title} · {formatMoney(quotation.totalCents, quotation.currency)}
              {quotation.validUntil ? ` · valid ${formatDate(quotation.validUntil)}` : ""}
            </p>
          </div>
          <Badge tone={quotationStatusTone(quotation.status)}>
            {quotationStatusLabel(quotation.status)}
          </Badge>
        </li>
      ))}
      {canWrite ? (
        <li>
          <Link
            href={`/quotations/new?clientId=${encodeURIComponent(clientId)}`}
            className="text-sm text-seal hover:underline"
          >
            Create another quotation
          </Link>
        </li>
      ) : null}
    </ul>
  );
}

function Contacts({
  clientId,
  canWrite,
  contacts,
}: {
  clientId: string;
  canWrite: boolean;
  contacts: Array<{
    id: string;
    name: string;
    title: string | null;
    email: string | null;
    phone: string | null;
    isPrimary: boolean;
  }>;
}) {
  return (
    <div className="grid gap-4">
      {canWrite ? <AddContactForm clientId={clientId} /> : null}
      {contacts.length === 0 ? (
        <EmptyState title="No contacts yet" description="Add the people you work with at this client." />
      ) : (
        <ul className="grid gap-2">
          {contacts.map((contact) => (
            <li key={contact.id} className="border border-line bg-paper-raised px-3 py-2">
              <p className="font-medium">
                {contact.name}
                {contact.isPrimary ? (
                  <Badge tone="seal" className="ml-2">
                    Primary
                  </Badge>
                ) : null}
              </p>
              <p className="text-sm text-ink-muted">
                {[contact.title, contact.email, contact.phone].filter(Boolean).join(" · ") || "No details"}
              </p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Notes({
  clientId,
  canWrite,
  notes,
}: {
  clientId: string;
  canWrite: boolean;
  notes: Array<{ id: string; body: string; createdAt: Date }>;
}) {
  return (
    <div className="grid gap-4">
      {canWrite ? <AddNoteForm clientId={clientId} /> : null}
      {notes.length === 0 ? (
        <EmptyState title="No notes yet" description="Keep a dated record of conversations and decisions." />
      ) : (
        <ol className="grid gap-2">
          {notes.map((note) => (
            <li key={note.id} className="border border-line bg-paper-raised px-3 py-2">
              <p className="text-xs text-ink-muted">{formatDate(note.createdAt)}</p>
              <p className="mt-1 whitespace-pre-wrap text-sm">{note.body}</p>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

function Documents({
  clientId,
  canWrite,
  documents,
}: {
  clientId: string;
  canWrite: boolean;
  documents: Array<{
    id: string;
    fileName: string;
    byteSize: number;
    createdAt: Date;
  }>;
}) {
  return (
    <div className="grid gap-4">
      {canWrite ? <UploadDocumentForm clientId={clientId} /> : null}
      {documents.length === 0 ? (
        <EmptyState
          title="No documents yet"
          description="Uploaded files stay private to this organization."
        />
      ) : (
        <ul className="grid gap-2">
          {documents.map((doc) => (
            <li
              key={doc.id}
              className="flex flex-wrap items-center justify-between gap-3 border border-line bg-paper-raised px-3 py-2"
            >
              <div className="min-w-0 flex-1">
                <p className="break-all font-medium">{doc.fileName}</p>
                <p className="text-xs text-ink-muted">
                  {formatBytes(doc.byteSize)} · {formatDate(doc.createdAt)}
                </p>
              </div>
              <a
                href={`/api/clients/${clientId}/documents/${doc.id}`}
                className="shrink-0 text-sm text-seal hover:underline"
              >
                Download
              </a>
            </li>
          ))}
        </ul>
      )}
    </div>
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
      <EmptyState title="No activity yet" description="Creates, edits, notes, and uploads will appear here." />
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

function labelForAction(action: string) {
  switch (action) {
    case "client.created":
      return "Client created";
    case "client.edited":
      return "Client edited";
    case "client.contact_added":
      return "Contact added";
    case "client.note_added":
      return "Note added";
    case "document.uploaded":
      return "Document uploaded";
    default:
      return action;
  }
}
