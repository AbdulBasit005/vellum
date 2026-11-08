import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { Table, THead, Th, Td } from "@/components/ui/table";
import { PermissionDenied } from "@/components/permission-denied";
import {
  AcceptQuotationButton,
  DeclineQuotationButton,
  IssueQuotationButton,
  VoidQuotationButton,
} from "@/features/quotations/components/quotation-actions";
import { QuotationDocumentLinks } from "@/features/quotations/components/quotation-document-links";
import {
  getQuotationDetailForOrg,
  listQuotationActivity,
  parsePackagesJson,
  parseServicesJson,
  parseTermsJson,
} from "@/features/quotations/service";
import {
  canAcceptOrDeclineQuotation,
  canVoidQuotation,
  quotationActivityLabel,
  quotationStatusLabel,
  quotationStatusTone,
} from "@/features/quotations/status";
import { db } from "@/lib/db";
import { formatDate, formatMoney } from "@/lib/format";
import { hasPermission } from "@/lib/permissions";
import { requireOrganization } from "@/server/session";

export const metadata: Metadata = { title: "Quotation" };

export default async function QuotationDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const context = await requireOrganization();
  if (!hasPermission(context.role, "quotations:read")) {
    return <PermissionDenied />;
  }

  const { id } = await params;
  const canWrite = hasPermission(context.role, "quotations:write");
  const quotation = await getQuotationDetailForOrg(db, {
    organizationId: context.organizationId,
    quotationId: id,
  });
  if (!quotation) {
    notFound();
  }

  const packages = parsePackagesJson(quotation.packagesJson);
  const services = parseServicesJson(quotation.servicesJson);
  const terms = parseTermsJson(quotation.termsJson);
  const activity = await listQuotationActivity(db, {
    organizationId: context.organizationId,
    quotationId: id,
  });
  const isIssuedOrLater = quotation.status !== "DRAFT";

  return (
    <div className="grid min-w-0 gap-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm text-ink-muted">
            <Link href="/quotations" className="hover:underline">
              Quotations
            </Link>
            <span aria-hidden="true"> / </span>
            <span className="break-words">{quotation.number}</span>
          </p>
          <h2 className="mt-1 break-words font-serif text-2xl text-pretty">{quotation.title}</h2>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <Badge tone={quotationStatusTone(quotation.status)}>
              {quotationStatusLabel(quotation.status)}
            </Badge>
            <span className="tabular text-sm text-ink-muted">
              {formatMoney(quotation.totalCents, quotation.currency)}
            </span>
            {quotation.client ? (
              <Link href={`/clients/${quotation.client.id}`} className="text-sm text-seal hover:underline">
                {quotation.client.name}
              </Link>
            ) : null}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {isIssuedOrLater ? <QuotationDocumentLinks quotationId={quotation.id} /> : null}
          {canWrite && quotation.status === "DRAFT" ? (
            <>
              <Link
                href={`/quotations/${quotation.id}/edit`}
                className="inline-flex h-10 shrink-0 items-center rounded-[var(--radius-md)] border border-line bg-paper-raised px-3 text-sm font-medium hover:border-line-strong"
              >
                Edit draft
              </Link>
              <IssueQuotationButton quotationId={quotation.id} />
            </>
          ) : null}
          {canWrite && canAcceptOrDeclineQuotation(quotation.status) ? (
            <>
              <AcceptQuotationButton quotationId={quotation.id} />
              <DeclineQuotationButton quotationId={quotation.id} />
            </>
          ) : null}
          {canWrite && canVoidQuotation(quotation.status) ? (
            <VoidQuotationButton quotationId={quotation.id} />
          ) : null}
        </div>
      </div>

      <dl className="grid gap-3 border border-line bg-paper-raised p-4 text-sm md:grid-cols-2">
        <Item label="Number" value={quotation.number} />
        <Item label="Client" value={quotation.client?.name} />
        <Item label="Currency" value={quotation.currency} />
        <Item label="Issue date" value={quotation.issuedAt ? formatDate(quotation.issuedAt) : "—"} />
        <Item label="Valid until" value={quotation.validUntil ? formatDate(quotation.validUntil) : "—"} />
        <Item label="Subject" value={quotation.subject} />
        <Item label="Recipient title" value={quotation.recipientTitle} />
        <Item label="Signatory" value={[quotation.signatoryName, quotation.signatoryTitle].filter(Boolean).join(" · ") || null} />
        <div className="md:col-span-2">
          <dt className="text-ink-muted">Introduction</dt>
          <dd className="mt-1 min-w-0 whitespace-pre-wrap break-words">{quotation.introBody || "—"}</dd>
        </div>
        <div className="md:col-span-2">
          <dt className="text-ink-muted">Closing</dt>
          <dd className="mt-1 min-w-0 whitespace-pre-wrap break-words">{quotation.closingBody || "—"}</dd>
        </div>
      </dl>

      {packages.length === 0 ? (
        <EmptyState title="No packages" description="Add at least one package before issuing this quotation." />
      ) : (
        <Table>
          <THead>
            <tr>
              <Th>Package</Th>
              <Th>Qty</Th>
              <Th>Unit price</Th>
              <Th>Amount</Th>
            </tr>
          </THead>
          <tbody>
            {packages.map((pkg, index) => (
              <tr key={`${pkg.title}-${index}`} className="border-b border-line last:border-b-0">
                <Td className="max-w-72 min-w-0 break-words">
                  <p>{pkg.title}</p>
                  {pkg.objective ? <p className="text-xs text-ink-muted">{pkg.objective}</p> : null}
                  {pkg.note ? <p className="text-xs text-ink-muted">{pkg.note}</p> : null}
                </Td>
                <Td className="tabular text-ink-muted">
                  {pkg.quantity} {pkg.unitLabel}
                </Td>
                <Td className="tabular text-ink-muted">
                  {formatMoney(pkg.unitPriceCents, quotation.currency)}
                </Td>
                <Td className="tabular">{formatMoney(pkg.lineCents, quotation.currency)}</Td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}

      {services.length > 0 ? (
        <section className="grid gap-2">
          <h3 className="font-serif text-lg">{quotation.servicesTitle?.trim() || "Services"}</h3>
          {quotation.servicesIntro ? (
            <p className="text-sm text-ink-muted whitespace-pre-wrap">{quotation.servicesIntro}</p>
          ) : null}
          <ul className="grid gap-2">
            {services.map((service, index) => (
              <li key={`${service.name}-${index}`} className="border border-line bg-paper-raised px-3 py-2 text-sm">
                <p className="font-medium">{service.name}</p>
                {service.description ? (
                  <p className="mt-1 whitespace-pre-wrap text-ink-muted">{service.description}</p>
                ) : null}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <dl className="grid max-w-md gap-2 border border-line bg-paper-raised p-4 text-sm">
        <div className="flex justify-between gap-3">
          <dt className="text-ink-muted">Subtotal</dt>
          <dd className="tabular">{formatMoney(quotation.subtotalCents, quotation.currency)}</dd>
        </div>
        <div className="flex justify-between gap-3">
          <dt className="text-ink-muted">Service charge</dt>
          <dd className="tabular">{formatMoney(quotation.serviceChargeCents, quotation.currency)}</dd>
        </div>
        <div className="flex justify-between gap-3 font-medium">
          <dt>Total</dt>
          <dd className="tabular">{formatMoney(quotation.totalCents, quotation.currency)}</dd>
        </div>
      </dl>

      {terms.length > 0 ? (
        <section className="grid gap-2">
          <h3 className="font-serif text-lg">Terms</h3>
          <ol className="grid list-decimal gap-2 pl-5 text-sm">
            {terms.map((term, index) => (
              <li key={`${index}-${term.slice(0, 24)}`} className="break-words">
                {term}
              </li>
            ))}
          </ol>
        </section>
      ) : null}

      {isIssuedOrLater ? (
        <section className="grid gap-2">
          <h3 className="font-serif text-lg">Issued snapshot</h3>
          <p className="text-sm text-ink-muted">
            PDFs render from details frozen on issue
            {quotation.issuedAt ? ` (${formatDate(quotation.issuedAt)})` : ""}.
            {quotation.status === "VOID"
              ? " Voiding keeps this content available."
              : " Issued content cannot be edited."}
          </p>
        </section>
      ) : null}

      <section className="grid gap-2">
        <h3 className="font-serif text-lg">Activity</h3>
        {activity.length === 0 ? (
          <EmptyState
            title="No activity yet"
            description="Creates, edits, issues, accepts, declines, voids, and PDF downloads appear here."
          />
        ) : (
          <ol className="grid gap-2">
            {activity.map((item) => (
              <li key={item.id} className="border border-line bg-paper-raised px-3 py-2 text-sm">
                <p className="font-medium">{quotationActivityLabel(item.action)}</p>
                <p className="text-ink-muted">
                  {item.actor?.name ?? "System"} · {formatDate(item.createdAt)}
                </p>
              </li>
            ))}
          </ol>
        )}
      </section>
    </div>
  );
}

function Item({ label, value }: { label: string; value: string | null | undefined }) {
  return (
    <div className="min-w-0">
      <dt className="text-ink-muted">{label}</dt>
      <dd className="mt-1 break-words">{value || "—"}</dd>
    </div>
  );
}
