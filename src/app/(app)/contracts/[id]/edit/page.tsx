import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Alert } from "@/components/ui/alert";
import { PermissionDenied } from "@/components/permission-denied";
import { EditContractForm } from "@/features/contracts/components/contract-form";
import { listActiveClientsForSelect } from "@/features/clients/service";
import { getContractDetailForOrg } from "@/features/contracts/service";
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
