"use client";

import { useActionState } from "react";
import Link from "next/link";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { createEmployeeAction, updateEmployeeAction } from "@/features/employees/actions";
import { EMPLOYEE_CURRENCIES } from "@/features/employees/schema";
import { centsToInput } from "@/features/contracts/money";
import type { FormState } from "@/lib/form-state";
import { formatDateInput } from "@/lib/format";

type Values = {
  name: string;
  email?: string | null;
  title?: string | null;
  status?: string | null;
  startDate?: Date | string | null;
  endDate?: Date | string | null;
  baseSalaryCents?: number | null;
  currency?: string | null;
  notes?: string | null;
};

const initial: FormState = {};

export function CreateEmployeeForm({ defaultCurrency }: { defaultCurrency: string }) {
  const [state, action, pending] = useActionState(createEmployeeAction, initial);
  return (
    <EmployeeFields
      state={state}
      action={action}
      pending={pending}
      cancelHref="/employees"
      defaultCurrency={defaultCurrency}
    />
  );
}

export function EditEmployeeForm({
  employeeId,
  values,
  defaultCurrency,
}: {
  employeeId: string;
  values: Values;
  defaultCurrency: string;
}) {
  const bound = updateEmployeeAction.bind(null, employeeId);
  const [state, action, pending] = useActionState(bound, initial);
  return (
    <EmployeeFields
      state={state}
      action={action}
      pending={pending}
      values={values}
      cancelHref={`/employees/${employeeId}`}
      defaultCurrency={defaultCurrency}
    />
  );
}

function EmployeeFields({
  state,
  action,
  pending,
  values,
  cancelHref,
  defaultCurrency,
}: {
  state: FormState;
  action: (payload: FormData) => void;
  pending: boolean;
  values?: Values;
  cancelHref: string;
  defaultCurrency: string;
}) {
  return (
    <form action={action} className="grid max-w-2xl gap-4">
      {state.error ? <Alert tone="danger" title={state.error} /> : null}
      <div className="grid gap-4 md:grid-cols-2">
        <Field id="name" label="Full name" error={state.fieldErrors?.name}>
          <Input
            id="name"
            name="name"
            required
            maxLength={120}
            defaultValue={values?.name ?? ""}
            autoComplete="name"
          />
        </Field>
        <Field id="title" label="Title" error={state.fieldErrors?.title}>
          <Input id="title" name="title" maxLength={120} defaultValue={values?.title ?? ""} />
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
        <Field id="status" label="Status" error={state.fieldErrors?.status}>
          <Select id="status" name="status" defaultValue={values?.status ?? "ACTIVE"}>
            <option value="ACTIVE">Active</option>
            <option value="ARCHIVED">Archived</option>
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
        <Field id="baseSalaryCents" label="Default basic pay" error={state.fieldErrors?.baseSalaryCents}>
          <Input
            id="baseSalaryCents"
            name="baseSalaryCents"
            inputMode="decimal"
            placeholder="0.00"
            defaultValue={
              values?.baseSalaryCents != null ? centsToInput(values.baseSalaryCents) : ""
            }
          />
        </Field>
        <Field id="currency" label="Currency" error={state.fieldErrors?.currency}>
          <Select
            id="currency"
            name="currency"
            defaultValue={values?.currency ?? defaultCurrency}
          >
            {EMPLOYEE_CURRENCIES.map((currency) => (
              <option key={currency} value={currency}>
                {currency}
              </option>
            ))}
          </Select>
        </Field>
      </div>
      <Field id="notes" label="Notes" error={state.fieldErrors?.notes}>
        <Textarea id="notes" name="notes" rows={4} maxLength={4000} defaultValue={values?.notes ?? ""} />
      </Field>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={pending}>
          {values ? "Save employee" : "Create employee"}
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
