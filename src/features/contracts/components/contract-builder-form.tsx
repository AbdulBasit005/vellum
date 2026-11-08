"use client";

import { useActionState, useEffect, useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { CONTRACT_CURRENCIES } from "@/features/contracts/schema";
import { createContractAction, saveBuilderAsTemplateAction, updateDraftContractAction } from "@/features/contracts/actions";
import { parseMoneyToCents, centsToInput } from "@/features/contracts/money";
import {
  BuilderStepper,
  builderHref,
  innerStepsFor,
  isInnerBuilderStep,
  type InnerBuilderStep,
} from "@/features/contracts/components/builder-stepper";
import { DocumentPreview } from "@/features/contracts/components/document-preview";
import { ClauseEditorList } from "@/features/contracts/components/clause-editor";
import { VariableInsert } from "@/features/contracts/components/variable-insert";
import {
  duplicateSnapshotClause,
  emptyCustomClause,
  emptyCustomSnapshot,
  emptyExtraParty,
  moveSnapshotClause,
  snapshotFromTemplate,
  validateSnapshotForGenerate,
  type SnapshotClause,
  type ContractBuilderSnapshot,
} from "@/features/contracts/builder";
import { renderSnapshotDocument, replacementContextFrom } from "@/features/templates/render";
import { BUILTIN_VARIABLES, extractVariableKeys, slugifyVariableKey } from "@/features/templates/variables";
import {
  emptyServiceLine,
  parseServicesTable,
  serializeServicesTable,
  type ServiceLine,
} from "@/features/templates/library/services-table";
import { formatMoney } from "@/lib/format";
import { formatDateInput } from "@/lib/format";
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

const MANAGED_VARIABLE_OPTIONS = [
  { key: "services.table", label: "Services table" },
  { key: "duration", label: "Duration" },
  { key: "renewal", label: "Renewal" },
  { key: "jurisdiction", label: "Governing jurisdiction" },
  { key: "provider.signerName", label: "Provider signer name" },
  { key: "provider.signerRole", label: "Provider signer role" },
  { key: "client.signerName", label: "Client signer name" },
  { key: "client.signerRole", label: "Client signer role" },
];

const initial: FormState = {};

function boundUpdateAction(contractId: string) {
  return updateDraftContractAction.bind(null, contractId);
}

function customDefault(template: BuilderTemplate | undefined, key: string, fallback = "") {
  const value = template?.variables.find((item) => item.key === key)?.defaultValue?.trim() ?? "";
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
  initialSnapshot,
  contractId,
  canSaveTemplate = false,
  values,
}: {
  organization: OrgParty;
  client: ClientOption;
  template?: BuilderTemplate;
  defaultCurrency?: string;
  initialStep?: InnerBuilderStep;
  initialSnapshot?: ContractBuilderSnapshot;
  contractId?: string;
  canSaveTemplate?: boolean;
  values?: {
    title?: string;
    description?: string | null;
    valueCents?: number | null;
    currency?: string | null;
    startDate?: Date | string | null;
    endDate?: Date | string | null;
    paymentTerms?: string | null;
  };
}) {
  const mode = template || initialSnapshot?.mode === "template" ? ("template" as const) : ("custom" as const);
  const stepOrder = innerStepsFor(mode);
  const [state, action, pending] = useActionState(
    contractId ? boundUpdateAction(contractId) : createContractAction,
    initial,
  );
  const [templateState, saveTemplateAction, templatePending] = useActionState(saveBuilderAsTemplateAction, initial);
  const [step, setStep] = useState<InnerBuilderStep>(
    stepOrder.includes(initialStep) ? initialStep : "details",
  );
  const [title, setTitle] = useState(
    values?.title ?? `${template?.name ?? "Custom contract"} — ${client.company || client.name}`,
  );
  const [description, setDescription] = useState(values?.description ?? "");
  const [value, setValue] = useState(centsToInput(values?.valueCents) || "");
  const [currency, setCurrency] = useState<(typeof CONTRACT_CURRENCIES)[number]>(() => {
    const fromValues = values?.currency;
    if (fromValues && (CONTRACT_CURRENCIES as readonly string[]).includes(fromValues)) {
      return fromValues as (typeof CONTRACT_CURRENCIES)[number];
    }
    return (CONTRACT_CURRENCIES as readonly string[]).includes(defaultCurrency)
      ? (defaultCurrency as (typeof CONTRACT_CURRENCIES)[number])
      : "USD";
  });
  const [startDate, setStartDate] = useState(values?.startDate ? formatDateInput(values.startDate) : "");
  const [endDate, setEndDate] = useState(values?.endDate ? formatDateInput(values.endDate) : "");
  const [paymentTerms, setPaymentTerms] = useState(values?.paymentTerms ?? organization.defaultPaymentTerms ?? "");
  const [duration, setDuration] = useState(
    initialSnapshot?.customVariables.duration ?? customDefault(template, "duration"),
  );
  const [renewal, setRenewal] = useState(
    initialSnapshot?.customVariables.renewal ?? customDefault(template, "renewal"),
  );
  const [jurisdiction, setJurisdiction] = useState(
    initialSnapshot?.customVariables.jurisdiction ??
      customDefault(template, "jurisdiction", template?.jurisdiction ?? ""),
  );
  const [providerSignerName, setProviderSignerName] = useState(
    initialSnapshot?.customVariables["provider.signerName"] ?? "",
  );
  const [providerSignerRole, setProviderSignerRole] = useState(
    initialSnapshot?.customVariables["provider.signerRole"] ?? "",
  );
  const [clientSignerName, setClientSignerName] = useState(
    initialSnapshot?.customVariables["client.signerName"] ?? "",
  );
  const [clientSignerRole, setClientSignerRole] = useState(
    initialSnapshot?.customVariables["client.signerRole"] ?? "",
  );
  const [snapshot, setSnapshot] = useState(() => {
    if (initialSnapshot) return initialSnapshot;
    if (template) {
      return snapshotFromTemplate({
        body: template.body,
        clauses: template.clauses,
      });
    }
    return emptyCustomSnapshot();
  });
  const [templateName, setTemplateName] = useState(template?.name ?? "");
  const [services, setServices] = useState<ServiceLine[]>(() =>
    parseServicesTable(initialSnapshot?.customVariables["services.table"]),
  );
  const [custom, setCustom] = useState<Record<string, string>>(() => {
    const fromTemplate = Object.fromEntries(
      (template?.variables ?? [])
        .filter((variable) => variable.source === "CUSTOM" && !MANAGED_CUSTOM_KEYS.has(variable.key))
        .map((variable) => [variable.key, variable.defaultValue ?? ""]),
    );
    const fromSnapshot = Object.fromEntries(
      Object.entries(initialSnapshot?.customVariables ?? {}).filter(([key]) => !MANAGED_CUSTOM_KEYS.has(key)),
    );
    return { ...fromTemplate, ...fromSnapshot };
  });
  const [stepError, setStepError] = useState<string | null>(null);
  const [clauseFieldErrors, setClauseFieldErrors] = useState<Record<string, string>>({});
  const [newFieldKey, setNewFieldKey] = useState("");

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
    const nextSnapshot: typeof snapshot = {
      ...snapshot,
      customVariables: {
        ...custom,
        "services.table": servicesTable,
        duration,
        renewal,
        jurisdiction,
        "provider.signerName": providerSignerName,
        "provider.signerRole": providerSignerRole,
        "client.signerName": clientSignerName,
        "client.signerRole": clientSignerRole,
      },
    };
    return renderSnapshotDocument({
      snapshot: nextSnapshot,
      variables: template?.variables ?? [],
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
        custom: nextSnapshot.customVariables,
      }),
    });
  }, [
    client,
    currency,
    custom,
    duration,
    endDate,
    jurisdiction,
    organization,
    paymentTerms,
    providerSignerName,
    providerSignerRole,
    clientSignerName,
    clientSignerRole,
    renewal,
    servicesTable,
    snapshot,
    startDate,
    template?.variables,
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
    if (current === "services" && mode === "template" && !services.some((row) => row.description.trim())) {
      fieldErrors.services = "Add at least one service.";
    }
    if (current === "clauses") {
      const result = validateSnapshotForGenerate(snapshot);
      Object.assign(fieldErrors, result.fieldErrors);
      if (result.error && Object.keys(result.fieldErrors).length === 0) {
        setStepError(result.error);
        setClauseFieldErrors({});
        return false;
      }
      setClauseFieldErrors(result.fieldErrors);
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
    const index = stepOrder.indexOf(current);
    const next = stepOrder[index + 1];
    if (next) go(next);
  }

  function updateClause(index: number, patch: Partial<SnapshotClause>) {
    setSnapshot((current) => ({
      ...current,
      clauses: current.clauses.map((clause, clauseIndex) =>
        clauseIndex === index ? { ...clause, ...patch } : clause,
      ),
    }));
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

  const variableOptions = useMemo(() => {
    const fromTemplate = (template?.variables ?? []).map((variable) => ({
      key: variable.key,
      label: variable.label,
    }));
    const extra = Object.keys(custom)
      .filter((key) => !fromTemplate.some((item) => item.key === key) && !MANAGED_CUSTOM_KEYS.has(key))
      .map((key) => ({ key, label: key }));
    const seen = new Set(fromTemplate.map((item) => item.key));
    const managed = MANAGED_VARIABLE_OPTIONS.filter((item) => {
      if (seen.has(item.key)) return false;
      seen.add(item.key);
      return true;
    });
    return [...fromTemplate, ...managed, ...extra];
  }, [custom, template?.variables]);

  const builderSnapshotJson = useMemo(
    () =>
      JSON.stringify({
        ...snapshot,
        customVariables: customVariables,
      }),
    [customVariables, snapshot],
  );

  function addCustomField() {
    const key = slugifyVariableKey(newFieldKey);
    if (!key) {
      setStepError("Enter a field key such as monthly_fee.");
      return;
    }
    if (BUILTIN_VARIABLES.some((variable) => variable.key === key) || MANAGED_CUSTOM_KEYS.has(key)) {
      setStepError("That field already exists. Insert it from the clause field picker.");
      return;
    }
    setCustom((current) => ({ ...current, [key]: current[key] ?? "" }));
    setNewFieldKey("");
    setStepError(null);
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    const submitter = "submitter" in event.nativeEvent ? (event.nativeEvent as SubmitEvent).submitter : null;
    const intent = submitter instanceof HTMLButtonElement ? submitter.value : "";
    if (intent !== "issue") return;
    if (title.trim().length < 2) {
      event.preventDefault();
      setStepError("Enter a contract title.");
      go("details");
      return;
    }
    const clauseResult = validateSnapshotForGenerate(snapshot);
    if (clauseResult.error) {
      event.preventDefault();
      setClauseFieldErrors(clauseResult.fieldErrors);
      setStepError(clauseResult.error);
      go("clauses");
      return;
    }
    const unresolved = extractVariableKeys(preview);
    if (unresolved.length > 0) {
      event.preventDefault();
      setStepError(
        `Replace unresolved fields before generating: ${unresolved.map((key) => `{{${key}}}`).join(", ")}.`,
      );
    }
  }

  const providerAddress = formatPostalAddress(organization);
  const clientAddress = formatPostalAddress(client);

  return (
    <div className="grid gap-4">
      <BuilderStepper
        current={step}
        templateId={template?.id}
        templateVersion={template?.publishedVersion}
        clientId={client.id}
        mode={mode}
        onInnerStep={go}
      />
      <form
        action={action}
        onSubmit={handleSubmit}
        className="grid min-w-0 gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(18rem,22rem)]"
      >
        <div className="grid min-w-0 gap-4">
          {state.error ? <Alert tone="danger" title={state.error} /> : null}
          {templateState.error ? <Alert tone="danger" title={templateState.error} /> : null}
          {stepError ? <Alert tone="danger" title={stepError} /> : null}
          {template ? <input type="hidden" name="templateId" value={template.id} /> : null}
          {template ? (
            <input type="hidden" name="templateVersion" value={String(template.publishedVersion)} />
          ) : null}
          <input type="hidden" name="clientId" value={client.id} />
          <input type="hidden" name="custom.services.table" value={servicesTable} />
          <input type="hidden" name="builderSnapshot" value={builderSnapshotJson} />

          {step === "details" ? (
            <section className="grid gap-4">
              <p className="text-sm text-ink-muted">
                {template
                  ? `Generating from ${template.name} v${template.publishedVersion}. Clause changes apply to this contract only.`
                  : "This custom contract is not tied to a library template. Add parties, fields, and clauses, then preview before saving."}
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
                <Field
                  key={key}
                  id={`custom-${key}`}
                  label={template?.variables.find((item) => item.key === key)?.label ?? key}
                >
                  <Input
                    id={`custom-${key}`}
                    name={`custom.${key}`}
                    maxLength={200}
                    value={custom[key] ?? ""}
                    onChange={(event) => setCustom((current) => ({ ...current, [key]: event.target.value }))}
                  />
                </Field>
              ))}
              <div className="grid gap-3 border border-line p-3">
                <div>
                  <h3 className="font-serif text-lg">Custom fields</h3>
                  <p className="text-sm text-ink-muted">
                    Add extra values and insert them into clauses as {`{{field.key}}`} using the field picker.
                  </p>
                </div>
                <div className="flex flex-wrap items-end gap-2">
                  <Field id="new-field-key" label="New field key">
                    <Input
                      id="new-field-key"
                      value={newFieldKey}
                      onChange={(event) => setNewFieldKey(event.target.value)}
                      placeholder="monthly_fee"
                      maxLength={60}
                    />
                  </Field>
                  <Button type="button" variant="secondary" onClick={addCustomField}>
                    Add field
                  </Button>
                </div>
              </div>
              <section className="grid gap-3 border border-line p-3">
                <div>
                  <h3 className="font-serif text-lg">Additional parties</h3>
                  <p className="text-sm text-ink-muted">
                    Optional. The organization and selected client are already the primary parties.
                  </p>
                </div>
                {snapshot.extraParties.map((party, index) => (
                  <div key={party.id} className="grid gap-2 border border-line bg-paper-sunken p-3">
                    <div className="grid gap-3 md:grid-cols-2">
                      <Field id={`party-role-${party.id}`} label="Role">
                        <Input
                          id={`party-role-${party.id}`}
                          value={party.role}
                          onChange={(event) =>
                            setSnapshot((current) => ({
                              ...current,
                              extraParties: current.extraParties.map((item) =>
                                item.id === party.id ? { ...item, role: event.target.value } : item,
                              ),
                            }))
                          }
                          placeholder="Guarantor"
                        />
                      </Field>
                      <Field
                        id={`party-name-${party.id}`}
                        label="Name"
                        error={clauseFieldErrors[`party-${index}-name`]}
                      >
                        <Input
                          id={`party-name-${party.id}`}
                          value={party.name}
                          onChange={(event) =>
                            setSnapshot((current) => ({
                              ...current,
                              extraParties: current.extraParties.map((item) =>
                                item.id === party.id ? { ...item, name: event.target.value } : item,
                              ),
                            }))
                          }
                        />
                      </Field>
                    </div>
                    <div className="grid gap-3 md:grid-cols-2">
                      <Field id={`party-company-${party.id}`} label="Company">
                        <Input
                          id={`party-company-${party.id}`}
                          value={party.company ?? ""}
                          onChange={(event) =>
                            setSnapshot((current) => ({
                              ...current,
                              extraParties: current.extraParties.map((item) =>
                                item.id === party.id ? { ...item, company: event.target.value } : item,
                              ),
                            }))
                          }
                        />
                      </Field>
                      <Field id={`party-email-${party.id}`} label="Email">
                        <Input
                          id={`party-email-${party.id}`}
                          type="email"
                          value={party.email ?? ""}
                          onChange={(event) =>
                            setSnapshot((current) => ({
                              ...current,
                              extraParties: current.extraParties.map((item) =>
                                item.id === party.id ? { ...item, email: event.target.value } : item,
                              ),
                            }))
                          }
                        />
                      </Field>
                    </div>
                    <div className="grid gap-3 md:grid-cols-2">
                      <Field id={`party-phone-${party.id}`} label="Phone">
                        <Input
                          id={`party-phone-${party.id}`}
                          value={party.phone ?? ""}
                          onChange={(event) =>
                            setSnapshot((current) => ({
                              ...current,
                              extraParties: current.extraParties.map((item) =>
                                item.id === party.id ? { ...item, phone: event.target.value } : item,
                              ),
                            }))
                          }
                        />
                      </Field>
                      <Field id={`party-address-${party.id}`} label="Address">
                        <Input
                          id={`party-address-${party.id}`}
                          value={party.address ?? ""}
                          onChange={(event) =>
                            setSnapshot((current) => ({
                              ...current,
                              extraParties: current.extraParties.map((item) =>
                                item.id === party.id ? { ...item, address: event.target.value } : item,
                              ),
                            }))
                          }
                        />
                      </Field>
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() =>
                        setSnapshot((current) => ({
                          ...current,
                          extraParties: current.extraParties.filter((item) => item.id !== party.id),
                        }))
                      }
                    >
                      Remove party
                    </Button>
                  </div>
                ))}
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() =>
                    setSnapshot((current) => ({
                      ...current,
                      extraParties: [...current.extraParties, emptyExtraParty()],
                    }))
                  }
                >
                  Add party
                </Button>
              </section>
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
                Line totals stay in this browser until you save. They are written into this contract snapshot as a
                table via {`{{services.table}}`}. Disable the Services clause later if this agreement has no schedule.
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
              <div>
                <h3 className="font-serif text-lg">Clauses</h3>
                <p className="text-sm text-ink-muted">
                  Enable, edit, and reorder clauses for this contract. The master template is not changed.
                  Disabled or deleted clauses are omitted from the preview and PDF.
                </p>
              </div>
              <Field
                id="preamble"
                label="Introduction"
                hint="Optional text before the first heading. Applies to this contract only."
              >
                <Textarea
                  id="preamble"
                  rows={4}
                  maxLength={20000}
                  value={snapshot.preamble}
                  onChange={(event) =>
                    setSnapshot((current) => ({ ...current, preamble: event.target.value }))
                  }
                />
              </Field>
              <VariableInsert
                selectId="preamble-variable-insert"
                variables={variableOptions}
                onInsert={(token) =>
                  setSnapshot((current) => ({
                    ...current,
                    preamble: `${current.preamble}${current.preamble ? " " : ""}${token}`,
                  }))
                }
              />
              <ClauseEditorList
                clauses={snapshot.clauses}
                fieldErrors={clauseFieldErrors}
                variables={variableOptions}
                onChange={updateClause}
                onMove={(id, direction) =>
                  setSnapshot((current) => ({
                    ...current,
                    clauses: moveSnapshotClause(current.clauses, id, direction),
                  }))
                }
                onDuplicate={(id) =>
                  setSnapshot((current) => ({
                    ...current,
                    clauses: duplicateSnapshotClause(current.clauses, id),
                  }))
                }
                onRemove={(id) =>
                  setSnapshot((current) => ({
                    ...current,
                    clauses: current.clauses.filter((clause) => clause.id !== id),
                  }))
                }
              />
              <Button
                type="button"
                variant="secondary"
                onClick={() =>
                  setSnapshot((current) => ({
                    ...current,
                    clauses: [...current.clauses, emptyCustomClause()],
                  }))
                }
              >
                Add custom clause
              </Button>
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
            <section className="grid gap-3">
              <div className="lg:hidden">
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
              </div>
            </section>
          ) : null}

          <div className="flex flex-wrap gap-2">
            {step !== "preview" ? (
              <Button type="button" onClick={() => continueFrom(step)}>
                Continue
              </Button>
            ) : (
              <>
                <Button type="submit" pending={pending}>
                  {pending ? "Saving…" : "Save draft"}
                </Button>
                <Button type="submit" name="intent" value="issue" variant="secondary" pending={pending}>
                  {pending ? "Generating…" : "Generate contract"}
                </Button>
              </>
            )}
            {step === "details" ? (
              <Link
                href={builderHref({
                  step: "parties",
                  templateId: template?.id,
                  templateVersion: template?.publishedVersion,
                  clientId: client.id,
                  custom: mode === "custom",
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
                  const index = stepOrder.indexOf(step);
                  const prev = stepOrder[index - 1];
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
      {canSaveTemplate && step === "preview" ? (
        <form action={saveTemplateAction} className="grid max-w-xl gap-3 border border-line p-3">
          <input type="hidden" name="builderSnapshot" value={builderSnapshotJson} />
          <input type="hidden" name="description" value={description} />
          <h3 className="font-serif text-lg">Save as template</h3>
          <p className="text-sm text-ink-muted">
            Enabled clauses are stored under Your templates. Later contracts can still toggle those clauses.
          </p>
          <Field id="templateName" label="Template name">
            <Input
              id="templateName"
              name="templateName"
              value={templateName}
              onChange={(event) => setTemplateName(event.target.value)}
              maxLength={120}
            />
          </Field>
          <Button type="submit" variant="secondary" pending={templatePending}>
            {templatePending ? "Saving…" : "Save as template"}
          </Button>
        </form>
      ) : null}
    </div>
  );
}
