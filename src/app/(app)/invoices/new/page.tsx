import type { Metadata } from "next";
import Link from "next/link";
import { EmptyState } from "@/components/ui/empty-state";
import { PermissionDenied } from "@/components/permission-denied";
import { CreateInvoiceForm } from "@/features/invoices/components/invoice-form";
import { listActiveClientsForSelect } from "@/features/clients/service";
import { listContractsForInvoiceSelect, nextInvoiceNumber } from "@/features/invoices/service";
import { listBankAccountsForOrg } from "@/features/organization/bank-accounts";
import { getOrganizationForOrg } from "@/features/organization/service";
import { hasPermission } from "@/lib/permissions";
import { requireOrganization } from "@/server/session";
import { db } from "@/lib/db";

export const metadata: Metadata = { title: "Create invoice" };

type SearchParams = Promise<{ clientId?: string }>;

export default async function NewInvoicePage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const context = await requireOrganization();
  if (!hasPermission(context.role, "invoices:write")) {
    return <PermissionDenied title="You cannot create invoices" />;
  }

  const params = await searchParams;
  const clients = await listActiveClientsForSelect(db, {
    organizationId: context.organizationId,
  });

  if (clients.length === 0) {
    return (
      <EmptyState
        title="Add a client first"
        description="Invoices are billed to a client in this organization."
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

  const [contracts, suggestedNumber, org, bankAccounts] = await Promise.all([
    listContractsForInvoiceSelect(db, {
      organizationId: context.organizationId,
    }),
    nextInvoiceNumber(db, context.organizationId),
    getOrganizationForOrg(db, context.organizationId),
    listBankAccountsForOrg(db, context.organizationId),
  ]);
  const requestedClientId = params.clientId?.trim();
  const defaultClientId = clients.some((client) => client.id === requestedClientId)
    ? requestedClientId
    : undefined;

  return (
    <div className="grid min-w-0 gap-4">
      <p className="text-sm text-ink-muted">
        Drafts can be edited. Issuing stores an immutable snapshot used for the PDF.
      </p>
      <CreateInvoiceForm
        clients={clients}
        contracts={contracts}
        suggestedNumber={suggestedNumber}
        defaultClientId={defaultClientId}
        defaults={{
          currency: org?.defaultCurrency ?? "USD",
          paymentTerms: org?.defaultPaymentTerms ?? undefined,
          bankName: org?.bankName ?? undefined,
          bankAccountName: org?.bankAccountName ?? undefined,
          bankAccountNumber: org?.bankAccountNumber ?? undefined,
          bankIban: org?.bankIban ?? undefined,
          bankSwiftOrBic: org?.bankSwiftOrBic ?? undefined,
        }}
        orgBankAccounts={bankAccounts.map((account) => ({
          id: account.id,
          label: account.label,
          isDefault: account.isDefault,
          bankAccountNumber: account.bankAccountNumber,
        }))}
      />
    </div>
  );
}
