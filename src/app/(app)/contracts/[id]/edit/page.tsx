import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Alert } from "@/components/ui/alert";
import { PermissionDenied } from "@/components/permission-denied";
import { EditContractForm } from "@/features/contracts/components/contract-form";
import { ContractBuilderForm } from "@/features/contracts/components/contract-builder-form";
import { listActiveClientsForSelect, getClientForOrg } from "@/features/clients/service";
import { getContractDetailForOrg } from "@/features/contracts/service";
import { parseBuilderSnapshotJson } from "@/features/contracts/builder";
import { getPublishedTemplateForOrg } from "@/features/templates/service";
import { getOrganizationForOrg, loadOrgBrand } from "@/features/organization/service";
import { brandImageDataUrl, pdfBrandFromOrg } from "@/features/organization/brand";
import { db } from "@/lib/db";
import { hasPermission } from "@/lib/permissions";
import { requireOrganization } from "@/server/session";

export const metadata: Metadata = { title: "Edit contract" };

export default async function EditContractPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const context = await requireOrganization();
  if (!hasPermission(context.role, "contracts:write")) {
    return <PermissionDenied title="You cannot edit contracts" />;
  }

  const { id } = await params;
  const contract = await getContractDetailForOrg(db, {
    organizationId: context.organizationId,
    contractId: id,
  });
  if (!contract) {
    notFound();
  }

  if (contract.status !== "DRAFT") {
    return (
      <Alert tone="warning" title="Only draft contracts can be edited">
        Create a new version to change an active contract.
      </Alert>
    );
  }

  const current = contract.versions.find((version) => version.version === contract.currentVersion);
  const snapshot = parseBuilderSnapshotJson(current?.builderJson);
  const clients = await listActiveClientsForSelect(db, {
    organizationId: context.organizationId,
  });
  if (contract.client && !clients.some((client) => client.id === contract.client?.id)) {
    clients.unshift({
      id: contract.client.id,
      name: contract.client.name,
      company: contract.client.company,
    });
  }

  if (snapshot && contract.clientId) {
    const [org, brand, selectedClient, published] = await Promise.all([
      getOrganizationForOrg(db, context.organizationId),
      loadOrgBrand(db, context.organizationId),
      getClientForOrg(db, { organizationId: context.organizationId, clientId: contract.clientId }),
      contract.templateId
        ? getPublishedTemplateForOrg(db, {
            organizationId: context.organizationId,
            templateId: contract.templateId,
            version: current?.templateVersion ?? undefined,
          })
        : Promise.resolve(null),
    ]);
    if (org && selectedClient) {
      return (
        <div className="grid gap-4">
          <p className="text-sm text-ink-muted">
            Editing draft v{contract.currentVersion} of {contract.title}. Clause changes apply to this snapshot
            only.
          </p>
          <ContractBuilderForm
            contractId={contract.id}
            initialSnapshot={snapshot}
            canSaveTemplate={hasPermission(context.role, "templates:write")}
            defaultCurrency={org.defaultCurrency ?? "USD"}
            template={
              published
                ? {
                    id: published.id,
                    name: published.name,
                    jurisdiction: published.publishedVersion.jurisdiction,
                    publishedVersion: published.publishedVersion.version,
                    body: published.publishedVersion.body,
                    clauses: published.publishedVersion.clauses.map((clause) => ({
                      key: clause.key,
                      title: clause.title,
                      body: clause.body,
                      isRequired: clause.isRequired,
                      sortOrder: clause.sortOrder,
                    })),
                    variables: published.publishedVersion.variables.map((variable) => ({
                      key: variable.key,
                      label: variable.label,
                      source: variable.source,
                      defaultValue: variable.defaultValue,
                      required: variable.required,
                    })),
                  }
                : undefined
            }
            values={{
              title: contract.title,
              description: contract.description,
              valueCents: contract.valueCents,
              currency: contract.currency,
              startDate: contract.startDate,
              endDate: contract.endDate,
              paymentTerms: contract.paymentTerms,
            }}
            organization={{
              name: org.name,
              contactEmail: org.contactEmail,
              phone: org.phone,
              website: org.website,
              addressLine1: org.addressLine1,
              addressLine2: org.addressLine2,
              city: org.city,
              region: org.region,
              postalCode: org.postalCode,
              country: org.country,
              defaultPaymentTerms: org.defaultPaymentTerms,
              brandColor: org.brandColor,
              logoDataUrl: brandImageDataUrl(brand?.logoBytes, brand?.logoContentType),
              textureDataUrl: brandImageDataUrl(brand?.textureBytes, brand?.textureContentType),
              contactLines: pdfBrandFromOrg(brand)?.contactLines ?? [],
            }}
            client={{
              id: selectedClient.id,
              name: selectedClient.name,
              company: selectedClient.company,
              email: selectedClient.email,
              phone: selectedClient.phone,
              addressLine1: selectedClient.addressLine1,
              addressLine2: selectedClient.addressLine2,
              city: selectedClient.city,
              region: selectedClient.region,
              postalCode: selectedClient.postalCode,
              country: selectedClient.country,
            }}
          />
        </div>
      );
    }
  }

  return (
    <div className="grid gap-4">
      <p className="text-sm text-ink-muted">
        Editing draft v{contract.currentVersion} of {contract.title}
      </p>
      {current?.templateVersion != null ? (
        <Alert tone="warning" title={`Generated from template v${current.templateVersion}`}>
          Saving this draft updates the contract snapshot only. It does not re-read or change the
          template.
        </Alert>
      ) : null}
      <EditContractForm
        contractId={contract.id}
        clients={clients}
        values={{
          clientId: contract.clientId,
          title: contract.title,
          description: contract.description,
          valueCents: contract.valueCents,
          currency: contract.currency,
          startDate: contract.startDate,
          endDate: contract.endDate,
          paymentTerms: contract.paymentTerms,
          body: current?.body ?? "",
        }}
      />
    </div>
  );
}
