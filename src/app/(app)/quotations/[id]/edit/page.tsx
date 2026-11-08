import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Alert } from "@/components/ui/alert";
import { PermissionDenied } from "@/components/permission-denied";
import { EditQuotationForm } from "@/features/quotations/components/quotation-form";
import { listActiveClientsForSelect } from "@/features/clients/service";
import {
  getQuotationDetailForOrg,
  parsePackagesJson,
  parseServicesJson,
  parseTermsJson,
} from "@/features/quotations/service";
import { db } from "@/lib/db";
import { hasPermission } from "@/lib/permissions";
import { requireOrganization } from "@/server/session";

export const metadata: Metadata = { title: "Edit quotation" };

export default async function EditQuotationPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const context = await requireOrganization();
  if (!hasPermission(context.role, "quotations:write")) {
    return <PermissionDenied title="You cannot edit quotations" />;
  }

  const { id } = await params;
  const quotation = await getQuotationDetailForOrg(db, {
    organizationId: context.organizationId,
    quotationId: id,
  });
  if (!quotation) {
    notFound();
  }

  if (quotation.status !== "DRAFT") {
    return (
      <Alert tone="warning" title="Only draft quotations can be edited">
        Void the issued quotation and create a new one to change package amounts or terms.
      </Alert>
    );
  }

  const clients = await listActiveClientsForSelect(db, {
    organizationId: context.organizationId,
  });
  if (quotation.client && !clients.some((client) => client.id === quotation.client.id)) {
    clients.unshift({
      id: quotation.client.id,
      name: quotation.client.name,
      company: quotation.client.company,
    });
  }

  const packages = parsePackagesJson(quotation.packagesJson);
  const services = parseServicesJson(quotation.servicesJson);
  const terms = parseTermsJson(quotation.termsJson);

  return (
    <div className="grid min-w-0 gap-4">
      <p className="text-sm text-ink-muted">Editing draft {quotation.number}</p>
      <EditQuotationForm
        quotationId={quotation.id}
        clients={clients}
        values={{
          clientId: quotation.clientId,
          title: quotation.title,
          subject: quotation.subject,
          introBody: quotation.introBody,
          closingBody: quotation.closingBody,
          recipientTitle: quotation.recipientTitle,
          signatoryName: quotation.signatoryName,
          signatoryTitle: quotation.signatoryTitle,
          currency: quotation.currency,
          validUntil: quotation.validUntil,
          serviceChargeCents: quotation.serviceChargeCents,
          servicesTitle: quotation.servicesTitle,
          servicesIntro: quotation.servicesIntro,
          packages,
          services,
          terms,
        }}
      />
    </div>
  );
}
