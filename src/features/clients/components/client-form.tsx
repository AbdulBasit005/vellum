"use client";

import { useActionState } from "react";
import Link from "next/link";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { createClientAction, updateClientAction } from "@/features/clients/actions";
import type { FormState } from "@/lib/form-state";

type Values = {
  name: string;
  company?: string | null;
  email?: string | null;
  phone?: string | null;
  addressLine1?: string | null;
  addressLine2?: string | null;
  city?: string | null;
  region?: string | null;
  postalCode?: string | null;
  country?: string | null;
  notes?: string | null;
  status?: string | null;
};

const initial: FormState = {};

export function CreateClientForm() {
  const [state, action, pending] = useActionState(createClientAction, initial);
  return <ClientFields state={state} action={action} pending={pending} cancelHref="/clients" />;
}

export function EditClientForm({ clientId, values }: { clientId: string; values: Values }) {
  const bound = updateClientAction.bind(null, clientId);
  const [state, action, pending] = useActionState(bound, initial);
  return (
    <ClientFields
      state={state}
      action={action}
      pending={pending}
      values={values}
      cancelHref={`/clients/${clientId}`}
    />
  );
}

function ClientFields({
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
      <div className="grid gap-4 md:grid-cols-2">
        <Field id="name" label="Client name" error={state.fieldErrors?.name}>
          <Input
            id="name"
            name="name"
            required
            maxLength={120}
            defaultValue={values?.name ?? ""}
            autoComplete="organization"
          />
        </Field>
        <Field id="company" label="Company" error={state.fieldErrors?.company}>
          <Input
            id="company"
            name="company"
            maxLength={200}
            defaultValue={values?.company ?? ""}
            autoComplete="organization"
          />
        </Field>
        <Field id="email" label="Email" error={state.fieldErrors?.email}>
          <Input
            id="email"
            name="email"
            type="email"
            maxLength={200}
            spellCheck={false}
            defaultValue={values?.email ?? ""}
            autoComplete="email"
          />
        </Field>
        <Field id="phone" label="Phone" error={state.fieldErrors?.phone}>
          <Input
            id="phone"
            name="phone"
            type="tel"
            maxLength={80}
            defaultValue={values?.phone ?? ""}
            autoComplete="tel"
          />
        </Field>
        <Field id="addressLine1" label="Address" error={state.fieldErrors?.addressLine1}>
          <Input
            id="addressLine1"
            name="addressLine1"
            maxLength={200}
            defaultValue={values?.addressLine1 ?? ""}
            autoComplete="address-line1"
          />
        </Field>
        <Field id="addressLine2" label="Address line 2" error={state.fieldErrors?.addressLine2}>
          <Input
            id="addressLine2"
            name="addressLine2"
            maxLength={200}
            defaultValue={values?.addressLine2 ?? ""}
            autoComplete="address-line2"
          />
        </Field>
        <Field id="city" label="City" error={state.fieldErrors?.city}>
          <Input id="city" name="city" maxLength={200} defaultValue={values?.city ?? ""} autoComplete="address-level2" />
        </Field>
        <Field id="region" label="Region" error={state.fieldErrors?.region}>
          <Input
            id="region"
            name="region"
            maxLength={200}
            defaultValue={values?.region ?? ""}
            autoComplete="address-level1"
          />
        </Field>
        <Field id="postalCode" label="Postal code" error={state.fieldErrors?.postalCode}>
          <Input
            id="postalCode"
            name="postalCode"
            maxLength={200}
            defaultValue={values?.postalCode ?? ""}
            autoComplete="postal-code"
          />
        </Field>
        <Field id="country" label="Country" error={state.fieldErrors?.country}>
          <Input
            id="country"
            name="country"
            maxLength={200}
            defaultValue={values?.country ?? ""}
            autoComplete="country-name"
          />
        </Field>
      </div>
      {values ? (
        <Field id="status" label="Status">
          <Select id="status" name="status" defaultValue={values.status ?? "ACTIVE"}>
            <option value="ACTIVE">Active</option>
            <option value="ARCHIVED">Archived</option>
          </Select>
        </Field>
      ) : null}
      <Field id="notes" label="Internal notes" error={state.fieldErrors?.notes}>
        <Textarea id="notes" name="notes" rows={4} maxLength={2000} defaultValue={values?.notes ?? ""} />
      </Field>
      <div className="flex gap-2">
        <Button type="submit" pending={pending}>
          {pending ? "Saving…" : values ? "Save client" : "Create client"}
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
