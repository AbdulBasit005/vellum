"use client";

import { useActionState } from "react";
import Link from "next/link";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { createTemplateAction, updateDraftTemplateAction } from "@/features/templates/actions";
import type { FormState } from "@/lib/form-state";

type Values = {
  name: string;
  description?: string | null;
  category?: string | null;
  jurisdiction?: string | null;
  body?: string | null;
};

const initial: FormState = {};

export function CreateTemplateForm() {
  const [state, action, pending] = useActionState(createTemplateAction, initial);
  return <TemplateFields state={state} action={action} pending={pending} cancelHref="/templates" />;
}

export function EditTemplateForm({
  templateId,
  values,
}: {
  templateId: string;
  values: Values;
}) {
  const bound = updateDraftTemplateAction.bind(null, templateId);
  const [state, action, pending] = useActionState(bound, initial);
  return (
    <TemplateFields
      state={state}
      action={action}
      pending={pending}
      values={values}
      cancelHref={`/templates/${templateId}`}
    />
  );
}

function TemplateFields({
  state,
  action,
  pending,
  values,
  cancelHref,
}: {
  state: FormState;
  action: (payload: FormData) => void;
  pending: boolean;
  values?: Values;
  cancelHref: string;
}) {
  return (
    <form action={action} className="grid max-w-2xl gap-4">
      {state.error ? <Alert tone="danger" title={state.error} /> : null}
      <Field id="name" label="Name" error={state.fieldErrors?.name}>
        <Input id="name" name="name" required maxLength={120} defaultValue={values?.name ?? ""} />
      </Field>
      <Field id="description" label="Description" error={state.fieldErrors?.description}>
        <Textarea
          id="description"
          name="description"
          rows={3}
          maxLength={2000}
          defaultValue={values?.description ?? ""}
        />
      </Field>
      <div className="grid gap-4 md:grid-cols-2">
        <Field id="category" label="Category" error={state.fieldErrors?.category}>
          <Input
            id="category"
            name="category"
            maxLength={80}
            defaultValue={values?.category ?? ""}
            placeholder="Services, NDA…"
          />
        </Field>
        <Field id="jurisdiction" label="Jurisdiction" error={state.fieldErrors?.jurisdiction}>
          <Input
            id="jurisdiction"
            name="jurisdiction"
            maxLength={80}
            defaultValue={values?.jurisdiction ?? ""}
            placeholder="England & Wales…"
          />
        </Field>
      </div>
      <Field
        id="body"
        label="Template body"
        hint="Use tokens such as {{client.name}}, {{company.name}}, and {{contract.title}}. Unknown tokens are left as written."
        error={state.fieldErrors?.body}
      >
        <Textarea id="body" name="body" rows={12} maxLength={40000} defaultValue={values?.body ?? ""} />
      </Field>
      <div className="flex gap-2">
        <Button type="submit" pending={pending}>
          {pending ? "Saving…" : values ? "Save draft" : "Create template"}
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
