import type { Metadata } from "next";
import Link from "next/link";
import { EmptyState } from "@/components/ui/empty-state";
import { PermissionDenied } from "@/components/permission-denied";
import { CreateQuotationForm } from "@/features/quotations/components/quotation-form";
import { listActiveClientsForSelect } from "@/features/clients/service";
import { nextQuotationNumber } from "@/features/quotations/service";
import { getOrganizationForOrg } from "@/features/organization/service";
import { hasPermission } from "@/lib/permissions";
import { requireOrganization } from "@/server/session";
import { db } from "@/lib/db";

export const metadata: Metadata = { title: "Create quotation" };

type SearchParams = Promise<{ clientId?: string }>;

export default async function NewQuotationPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const context = await requireOrganization();
  if (!hasPermission(context.role, "quotations:write")) {
    return <PermissionDenied title="You cannot create quotations" />;
  }

  const params = await searchParams;
  const clients = await listActiveClientsForSelect(db, {
    organizationId: context.organizationId,
  });

  if (clients.length === 0) {
    return (
      <EmptyState
        title="Add a client first"
        description="Quotations are addressed to a client in this organization."
        action={
          hasPermission(context.role, "clients:write") ? (
            <Link
              href="/clients/new"
              className="inline-flex h-10 items-center rounded-[var(--radius-md)] bg-seal px-3 text-sm font-medium text-paper-raised hover:bg-seal-hover"
            >
              Create client
            </Link>
          ) : null
        }
      />
    );
  }

  const [suggestedNumber, org] = await Promise.all([
    nextQuotationNumber(db, context.organizationId),
    getOrganizationForOrg(db, context.organizationId),
  ]);
  const requestedClientId = params.clientId?.trim();
  const defaultClientId = clients.some((client) => client.id === requestedClientId)
    ? requestedClientId
    : undefined;

  return (
    <div className="grid min-w-0 gap-4">
      <p className="text-sm text-ink-muted">
        Drafts can be edited. Issuing freezes client and organization details used on the PDF.
      </p>
      <CreateQuotationForm
        clients={clients}
        suggestedNumber={suggestedNumber}
        defaultClientId={defaultClientId}
        defaultCurrency={org?.defaultCurrency ?? "USD"}
      />
    </div>
  );
}
