import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { EmptyState } from "@/components/ui/empty-state";
import { PermissionDenied } from "@/components/permission-denied";
import { Select } from "@/components/ui/select";
import { ContractBuilderForm } from "@/features/contracts/components/contract-builder-form";
import {
  BuilderStepper,
  builderHref,
  isBuilderStep,
  isInnerBuilderStep,
} from "@/features/contracts/components/builder-stepper";
import { listActiveClientsForSelect, getClientForOrg } from "@/features/clients/service";
import {
  getPublishedTemplateForOrg,
  listImmutableTemplateVersionsForOrg,
  listPublishedTemplatesForSelect,
} from "@/features/templates/service";
import { getOrganizationForOrg, loadOrgBrand } from "@/features/organization/service";
import { brandImageDataUrl, pdfBrandFromOrg } from "@/features/organization/brand";
import { LibraryDisclaimerBanner } from "@/features/templates/components/library-browser";
import { UseLibraryTemplateButton } from "@/features/templates/components/use-library-template-button";
import {
  LIBRARY_CATEGORIES,
  searchLibraryTemplates,
} from "@/features/templates/library";
import { formatPostalAddress } from "@/lib/address";
import { hasPermission } from "@/lib/permissions";
import { requireOrganization } from "@/server/session";
import { db } from "@/lib/db";

export const metadata: Metadata = { title: "Contract builder" };

type SearchParams = Promise<{
  templateId?: string;
  templateVersion?: string;
  clientId?: string;
  step?: string;
  blank?: string;
  mode?: string;
  q?: string;
  category?: string;
}>;

export default async function NewContractPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const context = await requireOrganization();
  if (!hasPermission(context.role, "contracts:write")) {
    return <PermissionDenied title="You cannot create contracts" />;
  }

  const params = await searchParams;
  const customMode = params.mode === "custom" || params.blank === "1";
  const clients = await listActiveClientsForSelect(db, {
    organizationId: context.organizationId,
  });

  if (clients.length === 0) {
    return (
      <EmptyState
        title="Add a client first"
        description="Contracts belong to a client in this organization."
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

  const [publishedTemplates, org, brand] = await Promise.all([
    listPublishedTemplatesForSelect(db, {
      organizationId: context.organizationId,
    }),
    getOrganizationForOrg(db, context.organizationId),
    loadOrgBrand(db, context.organizationId),
  ]);
  const logoDataUrl = brandImageDataUrl(brand?.logoBytes, brand?.logoContentType);
  const textureDataUrl = brandImageDataUrl(brand?.textureBytes, brand?.textureContentType);
  const contactLines = pdfBrandFromOrg(brand)?.contactLines ?? [];

  if (params.blank === "1" && params.mode !== "custom") {
    redirect("/contracts/new?mode=custom&step=parties");
  }

  const templateId = params.templateId?.trim() || "";
  const requestedVersion = Number.parseInt(params.templateVersion ?? "", 10);
  const hasPinnedVersion = Number.isInteger(requestedVersion) && requestedVersion > 0;
  const selectedTemplate = templateId
    ? await listImmutableTemplateVersionsForOrg(db, {
        organizationId: context.organizationId,
        templateId,
      })
    : null;

  const latestPublishedVersion = selectedTemplate?.versions[0]?.version;
  const requestedStep = params.step === "client" ? "parties" : params.step === "build" ? "details" : params.step;
  const stepHint = isBuilderStep(requestedStep) ? requestedStep : "parties";

  if (templateId && latestPublishedVersion && !hasPinnedVersion) {
    redirect(
      builderHref({
        step: stepHint,
        templateId,
        templateVersion: latestPublishedVersion,
        clientId: params.clientId?.trim() || undefined,
      }),
    );
  }

  const published =
    templateId && hasPinnedVersion
      ? await getPublishedTemplateForOrg(db, {
          organizationId: context.organizationId,
          templateId,
          version: requestedVersion,
        })
      : null;

  if (templateId && latestPublishedVersion && hasPinnedVersion && !published) {
    redirect(
      builderHref({
        step: stepHint,
        templateId,
        templateVersion: latestPublishedVersion,
        clientId: params.clientId?.trim() || undefined,
      }),
    );
  }

  const clientId = params.clientId?.trim() || "";
  const selectedClient = clientId
    ? await getClientForOrg(db, {
        organizationId: context.organizationId,
        clientId,
      })
    : null;

  const canWriteTemplates = hasPermission(context.role, "templates:write");
  const q = params.q?.trim() ?? "";
  const category = LIBRARY_CATEGORIES.includes(params.category as (typeof LIBRARY_CATEGORIES)[number])
    ? params.category!
    : "";
  const libraryItems = searchLibraryTemplates(q, category || null);

  const step = resolveStep({
    requested: requestedStep,
    published: Boolean(published),
    selectedClient: Boolean(selectedClient),
    custom: customMode,
  });

  const pinnedVersion = published?.publishedVersion.version;

  return (
    <div className="grid min-w-0 gap-4">
      <p className="text-sm text-ink-muted">
        {customMode
          ? "Build a contract from clauses you add. Save a draft, preview, then generate. You can store the structure as a template later."
          : "The builder snapshots a published template version. Later template or catalog edits do not change the contract."}
      </p>
      {step === "choose" || step === "template" || step === "parties" ? (
        <BuilderStepper
          current={step}
          templateId={published?.id}
          templateVersion={pinnedVersion}
          clientId={selectedClient?.id}
          mode={customMode ? "custom" : "template"}
        />
      ) : null}

      {step === "choose" ? (
        <div className="grid gap-4 sm:grid-cols-2">
          <article className="grid gap-3 border border-line bg-paper-raised p-5">
            <h2 className="font-serif text-xl">Use template</h2>
            <p className="text-sm text-ink-muted">
              Start from a Vellum library template or one of your published templates. You can still disable,
              edit, and reorder clauses on this contract.
            </p>
            <Link
              href={builderHref({ step: "template" })}
              className="inline-flex h-10 w-fit items-center rounded-[var(--radius-md)] bg-seal px-3 text-sm font-medium text-paper-raised hover:bg-seal-hover"
            >
              Use template
            </Link>
          </article>
          <article className="grid gap-3 border border-line bg-paper-raised p-5">
            <h2 className="font-serif text-xl">Create custom contract</h2>
            <p className="text-sm text-ink-muted">
              Start from a blank agreement. Add parties, fields, and as many clauses as you need. No template is
              required.
            </p>
            <Link
              href={builderHref({ step: "parties", custom: true })}
              className="inline-flex h-10 w-fit items-center rounded-[var(--radius-md)] border border-line bg-paper-raised px-3 text-sm font-medium hover:border-line-strong"
            >
              Create custom contract
            </Link>
          </article>
        </div>
      ) : null}

      {step === "template" ? (
        <div className="grid gap-6">
          <LibraryDisclaimerBanner />
          <section className="grid gap-3">
            <h2 className="font-serif text-lg">Library</h2>
            <form method="get" className="flex flex-wrap items-end gap-2">
              <input type="hidden" name="step" value="template" />
              <div className="grid min-w-0 flex-1 basis-56 gap-1.5">
                <label htmlFor="builder-library-q" className="text-sm font-medium">
                  Search library
                </label>
                <input
                  id="builder-library-q"
                  name="q"
                  defaultValue={q}
                  maxLength={120}
                  className="h-10 w-full min-w-0 rounded-[var(--radius-md)] border border-line bg-paper-raised px-3 text-base md:text-sm focus:border-seal"
                />
              </div>
              <div className="grid gap-1.5">
                <label htmlFor="builder-library-category" className="text-sm font-medium">
                  Category
                </label>
                <Select id="builder-library-category" name="category" defaultValue={category} className="w-auto">
                  <option value="">All</option>
                  {LIBRARY_CATEGORIES.map((item) => (
                    <option key={item} value={item}>
                      {item}
                    </option>
                  ))}
                </Select>
              </div>
              <button
                type="submit"
                className="h-10 rounded-[var(--radius-md)] bg-seal px-3 text-sm font-medium text-paper-raised hover:bg-seal-hover"
              >
                Search
              </button>
            </form>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {libraryItems.slice(0, 9).map((item) => (
                <article key={item.key} className="flex min-w-0 flex-col gap-2 border border-line bg-paper-raised p-4">
                  <p className="text-xs font-medium tracking-wide text-ink-muted uppercase">{item.category}</p>
                  <h3 className="font-serif text-lg">{item.name}</h3>
                  <p className="text-sm text-ink-muted">{item.description}</p>
                  {canWriteTemplates ? (
                    <UseLibraryTemplateButton sourceKey={item.key} />
                  ) : (
                    <p className="text-sm text-ink-muted">An editor can install this template for the organization.</p>
                  )}
                </article>
              ))}
            </div>
            <p className="text-sm">
              <Link href="/templates?tab=library" className="text-seal hover:underline">
                Browse the full library
              </Link>
            </p>
          </section>

          <section className="grid max-w-xl gap-4">
            <h2 className="font-serif text-lg">Your published templates</h2>
            {publishedTemplates.length === 0 ? (
              <p className="text-sm text-ink-muted">
                None yet. Use a library template above, or{" "}
                {canWriteTemplates ? (
                  <Link href="/templates/new" className="text-seal hover:underline">
                    create a blank template
                  </Link>
                ) : (
                  "ask an editor to install one"
                )}
                .
              </p>
            ) : (
              <form method="get" className="grid gap-4">
                <input type="hidden" name="step" value="parties" />
                <div className="grid gap-1.5">
                  <label htmlFor="templateId" className="text-sm font-medium">
                    Template
                  </label>
                  <Select id="templateId" name="templateId" required defaultValue={templateId}>
                    <option value="" disabled>
                      Select a published template…
                    </option>
                    {publishedTemplates.map((template) => (
                      <option key={template.id} value={template.id}>
                        {template.name} · v{template.publishedVersion}
                        {template.category ? ` · ${template.category}` : ""}
                      </option>
                    ))}
                  </Select>
                </div>
                {selectedTemplate && selectedTemplate.versions.length > 0 ? (
                  <div className="grid gap-1.5">
                    <label htmlFor="templateVersion" className="text-sm font-medium">
                      Published version
                    </label>
                    <Select
                      id="templateVersion"
                      name="templateVersion"
                      defaultValue={String(pinnedVersion ?? selectedTemplate.versions[0].version)}
                    >
                      {selectedTemplate.versions.map((version) => (
                        <option key={version.version} value={String(version.version)}>
                          v{version.version} · {version.name}
                        </option>
                      ))}
                    </Select>
                  </div>
                ) : null}
                {templateId && !selectedTemplate ? (
                  <p className="text-sm text-danger">That template is not published in this organization.</p>
                ) : null}
                <div className="flex flex-wrap gap-2">
                  <button
                    type="submit"
                    className="h-10 rounded-[var(--radius-md)] bg-seal px-3 text-sm font-medium text-paper-raised hover:bg-seal-hover"
                  >
                    Continue
                  </button>
                  <Link href={builderHref({ step: "choose" })} className="inline-flex h-10 items-center px-3 text-sm text-seal hover:underline">
                    Create a custom contract
                  </Link>
                </div>
              </form>
            )}
            {publishedTemplates.length === 0 ? (
              <p className="text-sm">
                <Link href={builderHref({ step: "parties", custom: true })} className="text-seal hover:underline">
                  Create a custom contract
                </Link>
              </p>
            ) : null}
          </section>
        </div>
      ) : null}

      {step === "parties" && (published || customMode) ? (
        <form method="get" className="grid max-w-xl gap-4">
          <input type="hidden" name="step" value="details" />
          {customMode ? <input type="hidden" name="mode" value="custom" /> : null}
          {published ? <input type="hidden" name="templateId" value={published.id} /> : null}
          {published ? (
            <input type="hidden" name="templateVersion" value={String(published.publishedVersion.version)} />
          ) : null}
          <p className="text-sm text-ink-muted">
            {published
              ? `Using ${published.name} v${published.publishedVersion.version}.`
              : "Custom contract. Select the client this agreement belongs to."}
          </p>
          <section className="grid gap-1 border border-line bg-paper-raised p-4 text-sm">
            <h3 className="font-serif text-lg">Provider</h3>
            <p className="font-medium">{org?.name ?? context.organizationName}</p>
            {org ? (
              <p className="whitespace-pre-wrap text-ink-muted">{formatPostalAddress(org) || "No address on file."}</p>
            ) : null}
            <p className="text-ink-muted">
              {[org?.contactEmail, org?.phone, org?.website].filter(Boolean).join(" · ") || "No contact details on file."}
            </p>
            <p>
              <Link href="/settings/organization" className="text-seal hover:underline">
                Edit organization
              </Link>
              <span aria-hidden="true"> · </span>
              <Link href="/settings/branding" className="text-seal hover:underline">
                Branding
              </Link>
            </p>
          </section>
          <div className="grid gap-1.5">
            <label htmlFor="clientId" className="text-sm font-medium">
              Client
            </label>
            <Select id="clientId" name="clientId" required defaultValue={selectedClient?.id ?? ""}>
              <option value="" disabled>
                Select a client…
              </option>
              {clients.map((client) => (
                <option key={client.id} value={client.id}>
                  {client.company ? `${client.name} · ${client.company}` : client.name}
                </option>
              ))}
            </Select>
          </div>
          {selectedClient ? (
            <section className="grid gap-1 border border-line bg-paper-sunken p-4 text-sm">
              <p className="font-medium">{selectedClient.name}</p>
              {selectedClient.company ? <p>{selectedClient.company}</p> : null}
              <p className="whitespace-pre-wrap text-ink-muted">
                {formatPostalAddress(selectedClient) || "No address on file."}
              </p>
              <p className="text-ink-muted">
                {[selectedClient.email, selectedClient.phone].filter(Boolean).join(" · ") || "No contact details on file."}
              </p>
            </section>
          ) : null}
          {clientId && !selectedClient ? (
            <p className="text-sm text-danger">That client is not in this organization.</p>
          ) : null}
          <div className="flex flex-wrap gap-2">
            <button
              type="submit"
              className="h-10 rounded-[var(--radius-md)] bg-seal px-3 text-sm font-medium text-paper-raised hover:bg-seal-hover"
            >
              Continue
            </button>
            <Link
              href={
                customMode
                  ? builderHref({ step: "choose" })
                  : builderHref({
                      step: "template",
                      templateId: published?.id,
                      templateVersion: published?.publishedVersion.version,
                    })
              }
              className="inline-flex h-10 items-center px-3 text-sm text-seal hover:underline"
            >
              Back
            </Link>
          </div>
        </form>
      ) : null}

      {isInnerBuilderStep(step) && published && selectedClient && org ? (
        <ContractBuilderForm
          defaultCurrency={org.defaultCurrency ?? "USD"}
          initialStep={step}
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
            logoDataUrl,
            textureDataUrl,
            contactLines,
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
          canSaveTemplate={canWriteTemplates}
          template={{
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
          }}
        />
      ) : null}

      {isInnerBuilderStep(step) && customMode && !published && selectedClient && org ? (
        <ContractBuilderForm
          defaultCurrency={org.defaultCurrency ?? "USD"}
          initialStep={step}
          canSaveTemplate={canWriteTemplates}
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
            logoDataUrl,
            textureDataUrl,
            contactLines,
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
      ) : null}
    </div>
  );
}

function resolveStep(input: {
  requested: string | undefined;
  published: boolean;
  selectedClient: boolean;
  custom: boolean;
}) {
  if (input.custom) {
    if (input.requested === "choose") return "choose" as const;
    if (input.requested === "parties" || !input.selectedClient) return "parties" as const;
    if (isInnerBuilderStep(input.requested)) return input.requested;
    return "details" as const;
  }
  if (!input.published) {
    return input.requested === "template" ? ("template" as const) : ("choose" as const);
  }
  if (input.requested === "choose") return "choose" as const;
  if (input.requested === "template") return "template" as const;
  if (input.requested === "parties" || !input.selectedClient) return "parties" as const;
  if (isInnerBuilderStep(input.requested)) return input.requested;
  return "details" as const;
}
