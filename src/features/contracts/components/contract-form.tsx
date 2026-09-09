"use client";

import { useActionState } from "react";
import Link from "next/link";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { CONTRACT_CURRENCIES } from "@/features/contracts/schema";
import { createContractAction, updateDraftContractAction } from "@/features/contracts/actions";
import { centsToInput } from "@/features/contracts/money";
import type { FormState } from "@/lib/form-state";
import { formatDateInput } from "@/lib/format";

type ClientOption = { id: string; name: string; company: string | null };

type SelectedTemplate = {
  id: string;
  name: string;
  publishedVersion: number;
  clauses: Array<{ key: string; title: string; isRequired: boolean }>;
  customVariables: Array<{
    key: string;
    label: string;
    required: boolean;
    defaultValue: string | null;
  }>;
};

type Values = {
  clientId?: string | null;
  title: string;
  description?: string | null;
  valueCents?: number | null;
  currency?: string | null;
  startDate?: Date | string | null;
  endDate?: Date | string | null;
  paymentTerms?: string | null;
  body?: string | null;
};

const initial: FormState = {};

export function CreateContractForm({
  clients,
  template,
  defaultCurrency,
}: {
  clients: ClientOption[];
  template?: SelectedTemplate;
  defaultCurrency?: string;
}) {
  const [state, action, pending] = useActionState(createContractAction, initial);
  return (
    <ContractFields
      state={state}
      action={action}
      pending={pending}
      clients={clients}
      template={template}
      defaultCurrency={defaultCurrency}
      cancelHref="/contracts"
    />
  );
}

export function EditContractForm({
  contractId,
  values,
  clients,
}: {
  contractId: string;
  values: Values;
  clients: ClientOption[];
}) {
  const bound = updateDraftContractAction.bind(null, contractId);
  const [state, action, pending] = useActionState(bound, initial);
  return (
    <ContractFields
      state={state}
      action={action}
      pending={pending}
      values={values}
      clients={clients}
      cancelHref={`/contracts/${contractId}`}
    />
  );
}

function ContractFields({
  state,
  action,
  pending,
  values,
  clients,
  template,
  defaultCurrency,
  cancelHref,
}: {
  state: FormState;
  action: (payload: FormData) => void;
  pending: boolean;
  values?: Values;
  clients: ClientOption[];
  template?: SelectedTemplate;
  defaultCurrency?: string;
  cancelHref: string;
}) {
  const optionalClauses = template?.clauses.filter((clause) => !clause.isRequired) ?? [];
  const requiredClauses = template?.clauses.filter((clause) => clause.isRequired) ?? [];

  return (
    <form action={action} className="grid max-w-2xl gap-4">
      {state.error ? <Alert tone="danger" title={state.error} /> : null}
      {template ? <input type="hidden" name="templateId" value={template.id} /> : null}
      {template ? (
        <p className="text-sm text-ink-muted">
          Body is generated from {template.name} v{template.publishedVersion}. Later template edits do not
          change this contract.
        </p>
      ) : null}
      <Field id="clientId" label="Client" error={state.fieldErrors?.clientId}>
        <Select id="clientId" name="clientId" required defaultValue={values?.clientId ?? ""}>
          <option value="" disabled>
            Select a client…
          </option>
          {clients.map((client) => (
            <option key={client.id} value={client.id}>
              {client.company ? `${client.name} · ${client.company}` : client.name}
            </option>
          ))}
        </Select>
      </Field>
      <Field id="title" label="Title" error={state.fieldErrors?.title}>
        <Input id="title" name="title" required maxLength={160} defaultValue={values?.title ?? ""} />
      </Field>
      <Field id="description" label="Description" error={state.fieldErrors?.description}>
        <Textarea id="description" name="description" rows={3} maxLength={2000} defaultValue={values?.description ?? ""} />
      </Field>
      <div className="grid gap-4 md:grid-cols-2">
        <Field id="value" label="Value" error={state.fieldErrors?.value} hint="Optional. Use 1500.00">
          <Input
            id="value"
            name="value"
            inputMode="decimal"
            defaultValue={centsToInput(values?.valueCents)}
            placeholder="0.00"
          />
        </Field>
        <Field id="currency" label="Currency" error={state.fieldErrors?.currency}>
          <Select id="currency" name="currency" defaultValue={values?.currency ?? defaultCurrency ?? "USD"}>
            {CONTRACT_CURRENCIES.map((code) => (
              <option key={code} value={code}>
                {code}
              </option>
            ))}
          </Select>
        </Field>
        <Field id="startDate" label="Start date" error={state.fieldErrors?.startDate}>
          <Input
            id="startDate"
            name="startDate"
            type="date"
            defaultValue={values?.startDate ? formatDateInput(values.startDate) : ""}
          />
        </Field>
        <Field id="endDate" label="End date" error={state.fieldErrors?.endDate}>
          <Input
            id="endDate"
            name="endDate"
            type="date"
            defaultValue={values?.endDate ? formatDateInput(values.endDate) : ""}
          />
        </Field>
      </div>
      <Field id="paymentTerms" label="Payment terms" error={state.fieldErrors?.paymentTerms}>
        <Input
          id="paymentTerms"
          name="paymentTerms"
          maxLength={500}
          defaultValue={values?.paymentTerms ?? ""}
          placeholder="Net 30…"
        />
      </Field>
      {template && requiredClauses.length > 0 ? (
        <div className="grid gap-1.5">
          <p className="text-sm font-medium">Required clauses</p>
          <ul className="grid gap-1 text-sm text-ink-muted">
            {requiredClauses.map((clause) => (
              <li key={clause.key}>{clause.title}</li>
            ))}
          </ul>
        </div>
      ) : null}
      {template && optionalClauses.length > 0 ? (
        <fieldset className="grid gap-2">
          <legend className="text-sm font-medium">Optional clauses</legend>
          {optionalClauses.map((clause) => (
            <label key={clause.key} className="flex items-center gap-2 text-sm">
              <input type="checkbox" name="clauseKeys" value={clause.key} className="size-4" />
              {clause.title}
            </label>
          ))}
        </fieldset>
      ) : null}
      {template?.customVariables.map((variable) => (
        <Field
          key={variable.key}
          id={`custom-${variable.key}`}
          label={variable.label}
          error={state.fieldErrors?.[variable.key]}
        >
          <Input
            id={`custom-${variable.key}`}
            name={`custom.${variable.key}`}
            required={variable.required}
            maxLength={200}
            defaultValue={variable.defaultValue ?? ""}
          />
        </Field>
      ))}
      {template ? null : (
        <Field
          id="body"
          label="Agreement notes"
          hint="Plain-text working copy for this version. Use a published template to generate the body from variables and clauses."
          error={state.fieldErrors?.body}
        >
          <Textarea id="body" name="body" rows={6} maxLength={20000} defaultValue={values?.body ?? ""} />
        </Field>
      )}
      <div className="flex gap-2">
        <Button type="submit" pending={pending}>
          {pending ? "Saving…" : values ? "Save draft" : "Create contract"}
        </Button>
        <Link
          href={cancelHref}
          className="inline-flex h-10 items-center rounded-[var(--radius-md)] border border-line bg-paper-raised px-3 text-sm font-medium hover:border-line-strong"
        >
          Cancel
        </Link>
      </div>
    </form>
  );
}
