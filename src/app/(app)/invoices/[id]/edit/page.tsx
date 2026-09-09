import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Alert } from "@/components/ui/alert";
import { PermissionDenied } from "@/components/permission-denied";
import { EditInvoiceForm } from "@/features/invoices/components/invoice-form";
import { listActiveClientsForSelect } from "@/features/clients/service";
import { getInvoiceDetailForOrg, listContractsForInvoiceSelect } from "@/features/invoices/service";
import { listBankAccountsForOrg } from "@/features/organization/bank-accounts";
import { parseBankAccountsJson } from "@/lib/bank-payment";
import { db } from "@/lib/db";
import { hasPermission } from "@/lib/permissions";
import { requireOrganization } from "@/server/session";

export const metadata: Metadata = { title: "Edit invoice" };

export default async function EditInvoicePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const context = await requireOrganization();
  if (!hasPermission(context.role, "invoices:write")) {
    return <PermissionDenied title="You cannot edit invoices" />;
  }

  const { id } = await params;
  const invoice = await getInvoiceDetailForOrg(db, {
    organizationId: context.organizationId,
    invoiceId: id,
  });
  if (!invoice) {
    notFound();
  }

  if (invoice.status !== "DRAFT") {
    return (
      <Alert tone="warning" title="Only draft invoices can be edited">
        Void the issued invoice and create a new one to change billed amounts.
      </Alert>
    );
  }

  const clients = await listActiveClientsForSelect(db, {
    organizationId: context.organizationId,
  });
  if (invoice.client && !clients.some((client) => client.id === invoice.client.id)) {
    clients.unshift({
      id: invoice.client.id,
      name: invoice.client.name,
      company: invoice.client.company,
    });
  }

  const [contracts, bankAccounts] = await Promise.all([
    listContractsForInvoiceSelect(db, {
      organizationId: context.organizationId,
    }),
    listBankAccountsForOrg(db, context.organizationId),
  ]);

  const selectedFromJson = parseBankAccountsJson(invoice.bankAccountsJson);
  const selectedBankAccountIds = bankAccounts
    .filter((account) =>
      selectedFromJson.some(
        (selected) =>
          selected.bankAccountNumber === account.bankAccountNumber &&
          selected.bankIban === account.bankIban &&
          selected.label === account.label,
      ),
    )
    .map((account) => account.id);

  return (
    <div className="grid min-w-0 gap-4">
      <p className="text-sm text-ink-muted">Editing draft {invoice.number}</p>
      <EditInvoiceForm
        invoiceId={invoice.id}
        clients={clients}
        contracts={contracts}
        orgBankAccounts={bankAccounts.map((account) => ({
          id: account.id,
          label: account.label,
          isDefault: account.isDefault,
          bankAccountNumber: account.bankAccountNumber,
        }))}
        selectedBankAccountIds={
          selectedBankAccountIds.length > 0
            ? selectedBankAccountIds
            : bankAccounts.filter((account) => account.isDefault).map((account) => account.id)
        }
        values={{
          clientId: invoice.clientId,
          contractId: invoice.contractId,
          number: invoice.number,
          currency: invoice.currency,
          dueAt: invoice.dueAt,
          notes: invoice.notes,
          paymentTerms: invoice.paymentTerms,
          bankName: invoice.bankName,
          bankAccountName: invoice.bankAccountName,
          bankAccountNumber: invoice.bankAccountNumber,
          bankIban: invoice.bankIban,
          bankSwiftOrBic: invoice.bankSwiftOrBic,
          discountCents: invoice.discountCents,
          taxBps: invoice.taxBps,
          taxLabel: invoice.taxLabel,
          lines: invoice.lineItems.map((line) => ({
            description: line.description,
            quantityMilli: line.quantityMilli,
            unitPriceCents: line.unitPriceCents,
          })),
        }}
      />
    </div>
  );
}
