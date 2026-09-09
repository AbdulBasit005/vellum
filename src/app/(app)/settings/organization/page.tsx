import type { Metadata } from "next";
import Link from "next/link";
import { BankAccountsManager } from "@/features/organization/components/bank-accounts-manager";
import { OrganizationSettingsForm } from "@/features/organization/components/settings-forms";
import { listBankAccountsForOrg } from "@/features/organization/bank-accounts";
import { ORG_CURRENCIES } from "@/features/organization/schema";
import { getOrganizationForOrg, toPublicOrganization } from "@/features/organization/service";
import { db } from "@/lib/db";
import { requirePermission } from "@/server/session";

export const metadata: Metadata = { title: "Organization settings" };

function asOrgCurrency(value: string): (typeof ORG_CURRENCIES)[number] {
  return (ORG_CURRENCIES as readonly string[]).includes(value)
    ? (value as (typeof ORG_CURRENCIES)[number])
    : "USD";
}

export default async function OrganizationSettingsPage() {
  const context = await requirePermission("org:manage");
  const org = await getOrganizationForOrg(db, context.organizationId);
  if (!org) {
    return <p className="text-sm text-ink-muted">Organization not found.</p>;
  }
  const publicOrg = toPublicOrganization(org);
  const bankAccounts = await listBankAccountsForOrg(db, context.organizationId);

  return (
    <div className="grid gap-6">
      <header>
        <p className="text-sm text-ink-muted">
          <Link href="/settings" className="hover:text-ink">
            Settings
          </Link>
          <span aria-hidden="true"> / </span>
          Organization
        </p>
        <h1 className="font-serif text-2xl">Organization</h1>
        <p className="mt-1 text-sm text-ink-muted">
          Details used across invoices, PDFs, and the client portal. Existing signed documents are not rewritten.
        </p>
      </header>
      <OrganizationSettingsForm
        values={{
          name: publicOrg.name,
          website: publicOrg.website ?? undefined,
          contactEmail: publicOrg.contactEmail ?? undefined,
          phone: publicOrg.phone ?? undefined,
          addressLine1: publicOrg.addressLine1 ?? undefined,
          addressLine2: publicOrg.addressLine2 ?? undefined,
          city: publicOrg.city ?? undefined,
          region: publicOrg.region ?? undefined,
          postalCode: publicOrg.postalCode ?? undefined,
          country: publicOrg.country ?? undefined,
          defaultCurrency: asOrgCurrency(publicOrg.defaultCurrency),
          timezone: publicOrg.timezone,
          defaultPaymentTerms: publicOrg.defaultPaymentTerms ?? undefined,
        }}
      />
      <BankAccountsManager accounts={bankAccounts} />
    </div>
  );
}
