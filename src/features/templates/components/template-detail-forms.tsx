"use client";

import { useActionState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { addTemplateClauseAction, addTemplateVariableAction } from "@/features/templates/actions";
import { VARIABLE_SOURCES } from "@/features/templates/variables";
import type { FormState } from "@/lib/form-state";

const initial: FormState = {};

export function AddVariableForm({ templateId }: { templateId: string }) {
  const bound = addTemplateVariableAction.bind(null, templateId);
  const [state, action, pending] = useActionState(bound, initial);

  return (
    <form action={action} className="grid gap-3 border border-line bg-paper-raised p-3 md:grid-cols-2">
      {state.error ? <Alert tone="danger" title={state.error} /> : null}
      <Field id="variable-key" label="Key" hint="Used as {{key}} in the body." error={state.fieldErrors?.key}>
        <Input id="variable-key" name="key" required maxLength={60} placeholder="retainer" />
      </Field>
      <Field id="variable-label" label="Label" error={state.fieldErrors?.label}>
        <Input id="variable-label" name="label" required maxLength={80} placeholder="Retainer" />
      </Field>
      <Field id="variable-source" label="Source" error={state.fieldErrors?.source}>
        <Select id="variable-source" name="source" defaultValue="CUSTOM">
          {VARIABLE_SOURCES.map((source) => (
            <option key={source} value={source}>
              {source === "CLIENT"
                ? "Client"
                : source === "COMPANY"
                  ? "Company"
                  : source === "CONTRACT"
                    ? "Contract"
                    : "Custom"}
            </option>
          ))}
        </Select>
      </Field>
      <Field id="variable-default" label="Default value" error={state.fieldErrors?.defaultValue}>
        <Input id="variable-default" name="defaultValue" maxLength={200} />
      </Field>
      <label className="flex items-center gap-2 text-sm md:col-span-2">
        <input type="checkbox" name="required" className="size-4" />
        Required when creating a contract
      </label>
      <div className="md:col-span-2">
        <Button type="submit" pending={pending}>
          {pending ? "Adding…" : "Add variable"}
        </Button>
      </div>
    </form>
  );
}

export function AddClauseForm({ templateId }: { templateId: string }) {
  const bound = addTemplateClauseAction.bind(null, templateId);
  const [state, action, pending] = useActionState(bound, initial);

  return (
    <form action={action} className="grid gap-3 border border-line bg-paper-raised p-3">
      {state.error ? <Alert tone="danger" title={state.error} /> : null}
      <div className="grid gap-3 md:grid-cols-2">
        <Field id="clause-key" label="Key" error={state.fieldErrors?.key}>
          <Input id="clause-key" name="key" required maxLength={60} placeholder="confidentiality" />
        </Field>
        <Field id="clause-title" label="Title" error={state.fieldErrors?.title}>
          <Input id="clause-title" name="title" required maxLength={160} placeholder="Confidentiality" />
        </Field>
      </div>
      <Field id="clause-body" label="Clause text" error={state.fieldErrors?.body}>
        <Textarea id="clause-body" name="body" required rows={4} maxLength={8000} />
      </Field>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" name="isRequired" defaultChecked className="size-4" />
        Required on every contract from this template
      </label>
      <Button type="submit" pending={pending}>
        {pending ? "Adding…" : "Add clause"}
      </Button>
    </form>
  );
}
