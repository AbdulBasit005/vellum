"use client";

import { useActionState, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { CONTRACT_CURRENCIES } from "@/features/contracts/schema";
import { createContractAction } from "@/features/contracts/actions";
import { parseMoneyToCents, centsToInput } from "@/features/contracts/money";
import {
  BuilderStepper,
  builderHref,
  isInnerBuilderStep,
  type InnerBuilderStep,
} from "@/features/contracts/components/builder-stepper";
import { DocumentPreview } from "@/features/contracts/components/document-preview";
import {
  renderTemplateDocument,
  replacementContextFrom,
} from "@/features/templates/render";
import {
  emptyServiceLine,
  serializeServicesTable,
  type ServiceLine,
} from "@/features/templates/library/services-table";
import { formatMoney } from "@/lib/format";
import { formatPostalAddress } from "@/lib/address";
import { focusFirstInvalidField } from "@/lib/focus-invalid";
import type { FormState } from "@/lib/form-state";

type ClientOption = {
  id: string;
  name: string;
  company: string | null;
  email: string | null;
  phone: string | null;
  addressLine1?: string | null;
  addressLine2?: string | null;
  city?: string | null;
  region?: string | null;
  postalCode?: string | null;
  country?: string | null;
};

type OrgParty = {
  name: string;
  contactEmail: string | null;
  phone: string | null;
  website: string | null;
  addressLine1: string | null;
  addressLine2: string | null;
  city: string | null;
  region: string | null;
  postalCode: string | null;
  country: string | null;
  defaultPaymentTerms: string | null;
  brandColor: string | null;
  logoDataUrl: string | null;
  textureDataUrl: string | null;
  contactLines: string[];
};

type BuilderTemplate = {
  id: string;
  name: string;
  jurisdiction: string | null;
  publishedVersion: number;
  body: string;
  clauses: Array<{
    key: string;
    title: string;
    body: string;
    isRequired: boolean;
    sortOrder: number;
  }>;
  variables: Array<{
    key: string;
    label: string;
    source: string;
    defaultValue: string | null;
    required: boolean;
  }>;
};

const MANAGED_CUSTOM_KEYS = new Set([
  "services.table",
  "duration",
  "renewal",
  "jurisdiction",
  "provider.signerName",
  "provider.signerRole",
  "client.signerName",
  "client.signerRole",
]);

const initial: FormState = {};

function customDefault(template: BuilderTemplate, key: string, fallback = "") {
  const value = template.variables.find((item) => item.key === key)?.defaultValue?.trim() ?? "";
  if (!value || value.includes("{{")) return fallback;
  return value;
}

function lineTotalCents(quantity: string, rate: string) {
  const qty = Number(quantity.trim());
  const rateCents = parseMoneyToCents(rate);
  if (!Number.isFinite(qty) || qty <= 0 || rateCents == null) return null;
  return Math.round(qty * rateCents);
}

export function ContractBuilderForm({
  organization,
  client,
  template,
  defaultCurrency = "USD",
  initialStep = "details",
}: {
  organization: OrgParty;
  client: ClientOption;
  template: BuilderTemplate;
  defaultCurrency?: string;
  initialStep?: InnerBuilderStep;
}) {
  const [state, action, pending] = useActionState(createContractAction, initial);
  const [step, setStep] = useState<InnerBuilderStep>(initialStep);
  const [title, setTitle] = useState(`${template.name} — ${client.company || client.name}`);
  const [description, setDescription] = useState("");
  const [value, setValue] = useState("");
  const [currency, setCurrency] = useState<(typeof CONTRACT_CURRENCIES)[number]>(() =>
    (CONTRACT_CURRENCIES as readonly string[]).includes(defaultCurrency)
      ? (defaultCurrency as (typeof CONTRACT_CURRENCIES)[number])
      : "USD",
  );
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [paymentTerms, setPaymentTerms] = useState(organization.defaultPaymentTerms ?? "");
  const [duration, setDuration] = useState(customDefault(template, "duration"));
  const [renewal, setRenewal] = useState(customDefault(template, "renewal"));
  const [jurisdiction, setJurisdiction] = useState(
    customDefault(template, "jurisdiction", template.jurisdiction ?? ""),
  );
  const [providerSignerName, setProviderSignerName] = useState("");
  const [providerSignerRole, setProviderSignerRole] = useState("");
  const [clientSignerName, setClientSignerName] = useState("");
  const [clientSignerRole, setClientSignerRole] = useState("");
  const [selectedOptional, setSelectedOptional] = useState<string[]>([]);
  const [customClauses, setCustomClauses] = useState<Array<{ title: string; body: string }>>([]);
  const [services, setServices] = useState<ServiceLine[]>([emptyServiceLine()]);
  const [custom, setCustom] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      template.variables
        .filter((variable) => variable.source === "CUSTOM" && !MANAGED_CUSTOM_KEYS.has(variable.key))
        .map((variable) => [variable.key, variable.defaultValue ?? ""]),
    ),
  );
  const [stepError, setStepError] = useState<string | null>(null);

  const optionalClauses = template.clauses.filter((clause) => !clause.isRequired);
  const requiredClauses = template.clauses.filter((clause) => clause.isRequired);

  const servicesTable = useMemo(() => serializeServicesTable(services), [services]);
  const grandTotalCents = useMemo(
    () =>
      services.reduce((sum, row) => {
        const cents = lineTotalCents(row.quantity, row.rate);
        return sum + (cents ?? 0);
      }, 0),
    [services],
  );

  const customVariables = useMemo(
    () => ({
      ...custom,
      "services.table": servicesTable,
      duration,
      renewal,
      jurisdiction,
      "provider.signerName": providerSignerName,
      "provider.signerRole": providerSignerRole,
      "client.signerName": clientSignerName,
      "client.signerRole": clientSignerRole,
    }),
    [
      clientSignerName,
      clientSignerRole,
      custom,
      duration,
      jurisdiction,
      providerSignerName,
      providerSignerRole,
      renewal,
      servicesTable,
    ],
  );

  useEffect(() => {
    if (state.fieldErrors) focusFirstInvalidField(state.fieldErrors);
  }, [state.fieldErrors]);

  useEffect(() => {
    function onPop() {
      const next = new URL(window.location.href).searchParams.get("step");
      if (isInnerBuilderStep(next ?? "")) setStep(next as InnerBuilderStep);
    }
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  const preview = useMemo(() => {
    const cents = value.trim() ? parseMoneyToCents(value) : undefined;
    return renderTemplateDocument({
      body: template.body,
      clauses: template.clauses,
      selectedKeys: selectedOptional,
      variables: template.variables,
      customClauses: customClauses.filter((item) => item.title.trim() && item.body.trim()),
      context: replacementContextFrom({
        organizationName: organization.name,
        organization,
        client,
        data: {
          clientId: client.id,
          title: title.trim() || "Untitled contract",
          description: undefined,
          body: undefined,
          value: cents ?? undefined,
          currency,
          startDate: startDate ? new Date(`${startDate}T00:00:00.000Z`) : undefined,
          endDate: endDate ? new Date(`${endDate}T00:00:00.000Z`) : undefined,
          paymentTerms: paymentTerms.trim() || undefined,
        },
        custom: customVariables,
      }),
    });
  }, [
    client,
    currency,
    customClauses,
    customVariables,
    endDate,
    organization,
    paymentTerms,
    selectedOptional,
    startDate,
    template.body,
    template.clauses,
    template.variables,
    title,
    value,
  ]);

  function go(next: InnerBuilderStep) {
    setStepError(null);
    setStep(next);
    const url = new URL(window.location.href);
    url.searchParams.set("step", next);
    window.history.pushState({}, "", url.toString());
  }

  function validate(current: InnerBuilderStep) {
    const fieldErrors: Record<string, string> = {};
    if (current === "details" && title.trim().length < 2) {
      fieldErrors.title = "Enter a contract title.";
    }
    if (current === "services" && !services.some((row) => row.description.trim())) {
      fieldErrors.services = "Add at least one service.";
    }
    if (current === "signatures") {
      if (!providerSignerName.trim()) fieldErrors["provider.signerName"] = "Enter the provider signer name.";
      if (!clientSignerName.trim()) fieldErrors["client.signerName"] = "Enter the client signer name.";
    }
    if (Object.keys(fieldErrors).length) {
      setStepError("Check the highlighted fields before continuing.");
      focusFirstInvalidField(fieldErrors);
      return false;
    }
    return true;
  }

  function continueFrom(current: InnerBuilderStep) {
    if (!validate(current)) return;
    const order: InnerBuilderStep[] = ["details", "services", "clauses", "signatures", "preview"];
    const index = order.indexOf(current);
    const next = order[index + 1];
    if (next) go(next);
  }

  function toggleClause(key: string, checked: boolean) {
    setSelectedOptional((current) =>
      checked ? [...current, key] : current.filter((item) => item !== key),
    );
  }

  function updateService(index: number, patch: Partial<ServiceLine>) {
    setServices((current) => {
      const next = current.map((row, rowIndex) => {
        if (rowIndex !== index) return row;
        const updated = { ...row, ...patch };
        const cents = lineTotalCents(updated.quantity, updated.rate);
        updated.total = cents != null ? formatMoney(cents, currency) : "";
        return updated;
      });
      const total = next.reduce((sum, row) => {
        const cents = lineTotalCents(row.quantity, row.rate);
        return sum + (cents ?? 0);
      }, 0);
      if (total > 0) setValue(centsToInput(total));
      return next;
    });
  }

  const providerAddress = formatPostalAddress(organization);
  const clientAddress = formatPostalAddress(client);

  return (
    <div className="grid gap-4">
      <BuilderStepper
        current={step}
        templateId={template.id}
        templateVersion={template.publishedVersion}
        clientId={client.id}
        onInnerStep={go}
      />
      <form action={action} className="grid min-w-0 gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(18rem,22rem)]">
        <div className="grid min-w-0 gap-4">
          {state.error ? <Alert tone="danger" title={state.error} /> : null}
          {stepError ? <Alert tone="danger" title={stepError} /> : null}
          <input type="hidden" name="templateId" value={template.id} />
          <input type="hidden" name="templateVersion" value={String(template.publishedVersion)} />
          <input type="hidden" name="clientId" value={client.id} />
          <input type="hidden" name="custom.services.table" value={servicesTable} />
          {selectedOptional.map((key) => (
            <input key={key} type="hidden" name="clauseKeys" value={key} />
          ))}
          {customClauses.map((clause, index) => (
            <span key={index}>
              <input type="hidden" name="customClauseTitle" value={clause.title} />
              <input type="hidden" name="customClauseBody" value={clause.body} />
            </span>
          ))}

          {step === "details" ? (
            <section className="grid gap-4">
              <p className="text-sm text-ink-muted">
                Generating from {template.name} v{template.publishedVersion}. Values freeze into the snapshot when
                you save the draft.
              </p>
              <Field id="title" label="Title" error={state.fieldErrors?.title}>
                <Input
                  id="title"
                  name="title"
                  required
                  maxLength={160}
                  value={title}
                  onChange={(event) => setTitle(event.target.value)}
                />
              </Field>
              <Field id="description" label="Description" error={state.fieldErrors?.description}>
                <Textarea
                  id="description"
                  name="description"
                  rows={3}
                  maxLength={2000}
                  value={description}
                  onChange={(event) => setDescription(event.target.value)}
                />
              </Field>
              <div className="grid gap-4 md:grid-cols-2">
                <Field id="startDate" label="Start date" error={state.fieldErrors?.startDate}>
                  <Input
                    id="startDate"
                    name="startDate"
                    type="date"
                    value={startDate}
                    onChange={(event) => setStartDate(event.target.value)}
                  />
                </Field>
                <Field id="endDate" label="End date" error={state.fieldErrors?.endDate}>
                  <Input
                    id="endDate"
                    name="endDate"
                    type="date"
                    value={endDate}
                    onChange={(event) => setEndDate(event.target.value)}
                  />
                </Field>
                <Field id="currency" label="Currency" error={state.fieldErrors?.currency}>
                  <Select
                    id="currency"
                    name="currency"
                    value={currency}
                    onChange={(event) => setCurrency(event.target.value as (typeof CONTRACT_CURRENCIES)[number])}
                  >
                    {CONTRACT_CURRENCIES.map((code) => (
                      <option key={code} value={code}>
                        {code}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field
                  id="value"
                  label="Contract value"
                  error={state.fieldErrors?.value}
                  hint="Filled from the services total when rates are entered."
                >
                  <Input
                    id="value"
                    name="value"
                    inputMode="decimal"
                    placeholder="0.00"
                    value={value}
                    onChange={(event) => setValue(event.target.value)}
                  />
                </Field>
              </div>
              <Field id="paymentTerms" label="Payment terms" error={state.fieldErrors?.paymentTerms}>
                <Input
                  id="paymentTerms"
                  name="paymentTerms"
                  maxLength={500}
                  value={paymentTerms}
                  onChange={(event) => setPaymentTerms(event.target.value)}
                />
              </Field>
              <Field id="duration" label="Duration">
                <Input
                  id="duration"
                  name="custom.duration"
                  maxLength={200}
                  value={duration}
                  onChange={(event) => setDuration(event.target.value)}
                />
              </Field>
              <Field id="renewal" label="Renewal">
                <Input
                  id="renewal"
                  name="custom.renewal"
                  maxLength={200}
                  value={renewal}
                  onChange={(event) => setRenewal(event.target.value)}
                />
              </Field>
              <Field
                id="jurisdiction"
                label="Governing jurisdiction"
                hint="Applies to this contract snapshot only."
              >
                <Input
                  id="jurisdiction"
                  name="custom.jurisdiction"
                  maxLength={200}
                  value={jurisdiction}
                  onChange={(event) => setJurisdiction(event.target.value)}
                />
              </Field>
              {Object.keys(custom).map((key) => (
                <Field key={key} id={`custom-${key}`} label={template.variables.find((item) => item.key === key)?.label ?? key}>
                  <Input
                    id={`custom-${key}`}
                    name={`custom.${key}`}
                    maxLength={200}
                    value={custom[key] ?? ""}
                    onChange={(event) => setCustom((current) => ({ ...current, [key]: event.target.value }))}
                  />
                </Field>
              ))}
            </section>
          ) : (
            <>
              <input type="hidden" name="title" value={title} />
              <input type="hidden" name="description" value={description} />
              <input type="hidden" name="currency" value={currency} />
              <input type="hidden" name="value" value={value} />
              <input type="hidden" name="startDate" value={startDate} />
              <input type="hidden" name="endDate" value={endDate} />
              <input type="hidden" name="paymentTerms" value={paymentTerms} />
              <input type="hidden" name="custom.duration" value={duration} />
              <input type="hidden" name="custom.renewal" value={renewal} />
              <input type="hidden" name="custom.jurisdiction" value={jurisdiction} />
              {Object.entries(custom).map(([key, item]) => (
                <input key={key} type="hidden" name={`custom.${key}`} value={item} />
              ))}
            </>
          )}

          {step === "services" ? (
            <section className="grid gap-3">
              <h3 className="font-serif text-lg">Services</h3>
              <p className="text-sm text-ink-muted">
                Line totals stay in this browser until you save. They are written into the contract snapshot as a
                table.
              </p>
              {state.fieldErrors?.services ? (
                <p id="services-error" className="text-sm text-danger" role="alert">
                  {state.fieldErrors.services}
                </p>
              ) : null}
              <div className="overflow-x-auto">
                <table className="w-full min-w-[40rem] border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-line">
                      <th className="py-2 pr-2 font-medium">Service</th>
                      <th className="py-2 pr-2 font-medium">Description</th>
                      <th className="py-2 pr-2 font-medium">Qty</th>
                      <th className="py-2 pr-2 font-medium">Rate</th>
                      <th className="py-2 font-medium">Total</th>
                    </tr>
                  </thead>
                  <tbody>
                    {services.map((row, index) => (
                      <tr key={index} className="border-b border-line align-top">
                        <td className="py-2 pr-2">
                          <Input
                            aria-label={`Service ${index + 1}`}
                            value={row.description}
                            onChange={(event) => updateService(index, { description: event.target.value })}
                          />
                        </td>
                        <td className="py-2 pr-2">
                          <Input
                            aria-label={`Description ${index + 1}`}
                            value={row.detail}
                            onChange={(event) => updateService(index, { detail: event.target.value })}
                          />
                        </td>
                        <td className="w-20 py-2 pr-2">
                          <Input
                            aria-label={`Quantity ${index + 1}`}
                            inputMode="decimal"
                            value={row.quantity}
                            onChange={(event) => updateService(index, { quantity: event.target.value })}
                          />
                        </td>
                        <td className="w-28 py-2 pr-2">
                          <Input
                            aria-label={`Rate ${index + 1}`}
                            inputMode="decimal"
                            placeholder="0.00"
                            value={row.rate}
                            onChange={(event) => updateService(index, { rate: event.target.value })}
                          />
                        </td>
                        <td className="w-28 py-2 tabular text-ink-muted">{row.total || "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Button type="button" variant="secondary" onClick={() => setServices((current) => [...current, emptyServiceLine()])}>
                  Add line
                </Button>
                <p className="text-sm font-medium tabular">
                  Total {grandTotalCents > 0 ? formatMoney(grandTotalCents, currency) : "—"}
                </p>
              </div>
            </section>
          ) : null}

          {step === "clauses" ? (
            <section className="grid gap-4">
              {requiredClauses.length > 0 ? (
                <div className="grid gap-2">
                  <h3 className="font-serif text-lg">Required clauses</h3>
                  <ul className="grid gap-2 text-sm">
                    {requiredClauses.map((clause) => (
                      <li key={clause.key}>
                        <p className="font-medium">{clause.title}</p>
                        <p className="text-ink-muted">{clause.body.slice(0, 180)}</p>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
              {optionalClauses.length > 0 ? (
                <fieldset className="grid gap-2">
                  <legend className="font-serif text-lg">Optional clauses</legend>
                  {optionalClauses.map((clause) => (
                    <label key={clause.key} className="flex items-start gap-2 text-sm">
                      <input
                        type="checkbox"
                        className="mt-0.5 size-4"
                        checked={selectedOptional.includes(clause.key)}
                        onChange={(event) => toggleClause(clause.key, event.target.checked)}
                      />
                      <span>
                        <span className="font-medium text-ink">{clause.title}</span>
                        <span className="mt-0.5 block text-ink-muted">{clause.body.slice(0, 160)}</span>
                      </span>
                    </label>
                  ))}
                </fieldset>
              ) : null}
              <div className="grid gap-3">
                <h3 className="font-serif text-lg">Custom clauses</h3>
                <p className="text-sm text-ink-muted">Added to this contract snapshot only. The live template is not changed.</p>
                {customClauses.map((clause, index) => (
                  <div key={index} className="grid gap-2 border border-line p-3">
                    <Field id={`custom-clause-title-${index}`} label="Title">
                      <Input
                        id={`custom-clause-title-${index}`}
                        value={clause.title}
                        onChange={(event) =>
                          setCustomClauses((current) =>
                            current.map((item, itemIndex) =>
                              itemIndex === index ? { ...item, title: event.target.value } : item,
                            ),
                          )
                        }
                      />
                    </Field>
                    <Field id={`custom-clause-body-${index}`} label="Text">
                      <Textarea
                        id={`custom-clause-body-${index}`}
                        rows={4}
                        value={clause.body}
                        onChange={(event) =>
                          setCustomClauses((current) =>
                            current.map((item, itemIndex) =>
                              itemIndex === index ? { ...item, body: event.target.value } : item,
                            ),
                          )
                        }
                      />
                    </Field>
                  </div>
                ))}
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => setCustomClauses((current) => [...current, { title: "", body: "" }])}
                >
                  Add custom clause
                </Button>
              </div>
            </section>
          ) : null}

          {step === "signatures" ? (
            <section className="grid gap-4">
              <p className="text-sm text-ink-muted">
                These names appear on the issued agreement. Leave a field blank if you do not know the signer yet.
              </p>
              <div className="grid gap-4 md:grid-cols-2">
                <Field id="provider.signerName" label="Provider signer name">
                  <Input
                    id="provider.signerName"
                    name="custom.provider.signerName"
                    value={providerSignerName}
                    onChange={(event) => setProviderSignerName(event.target.value)}
                    placeholder="Full name"
                    autoComplete="name"
                  />
                </Field>
                <Field id="provider.signerRole" label="Provider signer role">
                  <Input
                    id="provider.signerRole"
                    name="custom.provider.signerRole"
                    value={providerSignerRole}
                    onChange={(event) => setProviderSignerRole(event.target.value)}
                    placeholder="Title or role"
                    autoComplete="organization-title"
                  />
                </Field>
                <Field id="client.signerName" label="Client signer name">
                  <Input
                    id="client.signerName"
                    name="custom.client.signerName"
                    value={clientSignerName}
                    onChange={(event) => setClientSignerName(event.target.value)}
                    placeholder="Full name"
                    autoComplete="name"
                  />
                </Field>
                <Field id="client.signerRole" label="Client signer role">
                  <Input
                    id="client.signerRole"
                    name="custom.client.signerRole"
                    value={clientSignerRole}
                    onChange={(event) => setClientSignerRole(event.target.value)}
                    placeholder="Title or role"
                    autoComplete="organization-title"
                  />
                </Field>
              </div>
            </section>
          ) : (
            <>
              <input type="hidden" name="custom.provider.signerName" value={providerSignerName} />
              <input type="hidden" name="custom.provider.signerRole" value={providerSignerRole} />
              <input type="hidden" name="custom.client.signerName" value={clientSignerName} />
              <input type="hidden" name="custom.client.signerRole" value={clientSignerRole} />
            </>
          )}

          {step === "preview" ? (
            <section className="grid gap-3 lg:hidden">
              <h3 className="font-serif text-lg">Preview</h3>
              <DocumentPreview
                title={title}
                body={preview}
                brand={{
                  organizationName: organization.name,
                  brandColor: organization.brandColor,
                  logoDataUrl: organization.logoDataUrl,
                  textureDataUrl: organization.textureDataUrl,
                  contactLines: organization.contactLines,
                  clientName: client.name,
                  clientCompany: client.company,
                }}
              />
            </section>
          ) : null}

          <div className="flex flex-wrap gap-2">
            {step !== "preview" ? (
              <Button type="button" onClick={() => continueFrom(step)}>
                Continue
              </Button>
            ) : (
              <Button type="submit" pending={pending}>
                {pending ? "Creating…" : "Save draft"}
              </Button>
            )}
            {step === "details" ? (
              <Link
                href={builderHref({
                  step: "parties",
                  templateId: template.id,
                  templateVersion: template.publishedVersion,
                  clientId: client.id,
                })}
                className="inline-flex h-10 items-center rounded-[var(--radius-md)] border border-line bg-paper-raised px-3 text-sm font-medium hover:border-line-strong"
              >
                Back
              </Link>
            ) : (
              <Button
                type="button"
                variant="secondary"
                onClick={() => {
                  const order: InnerBuilderStep[] = ["details", "services", "clauses", "signatures", "preview"];
                  const index = order.indexOf(step);
                  const prev = order[index - 1];
                  if (prev) go(prev);
                }}
              >
                Back
              </Button>
            )}
          </div>
        </div>

        <aside className="hidden min-w-0 lg:sticky lg:top-4 lg:grid lg:self-start">
          <div className="mb-3 grid gap-2 border border-line bg-paper-sunken p-3 text-sm">
            <p>
              <span className="text-ink-muted">Provider. </span>
              {organization.name}
            </p>
            {providerAddress ? <p className="whitespace-pre-wrap text-ink-muted">{providerAddress}</p> : null}
            <p>
              <Link href="/settings/organization" className="text-seal hover:underline">
                Organization settings
              </Link>
              <span aria-hidden="true"> · </span>
              <Link href="/settings/branding" className="text-seal hover:underline">
                Branding
              </Link>
            </p>
            <p className="mt-2">
              <span className="text-ink-muted">Client. </span>
              {client.company ? `${client.name} · ${client.company}` : client.name}
            </p>
            {clientAddress ? <p className="whitespace-pre-wrap text-ink-muted">{clientAddress}</p> : null}
            {client.email || client.phone ? (
              <p className="text-ink-muted">{[client.email, client.phone].filter(Boolean).join(" · ")}</p>
            ) : null}
          </div>
          <DocumentPreview
            title={title}
            body={preview}
            brand={{
              organizationName: organization.name,
              brandColor: organization.brandColor,
              logoDataUrl: organization.logoDataUrl,
              textureDataUrl: organization.textureDataUrl,
              contactLines: organization.contactLines,
              clientName: client.name,
              clientCompany: client.company,
            }}
          />
        </aside>
      </form>
    </div>
  );
}
