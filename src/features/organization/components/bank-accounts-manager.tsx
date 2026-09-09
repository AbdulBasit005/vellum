"use client";

import { useActionState, useEffect } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  createBankAccountAction,
  deleteBankAccountAction,
  updateBankAccountAction,
  type OrgFormState,
} from "@/features/organization/actions";
import type { PublicBankAccount } from "@/features/organization/bank-accounts";
import { focusFirstInvalidField } from "@/lib/focus-invalid";

const initial: OrgFormState = {};

function BankAccountFields({
  prefix,
  defaults,
  fieldErrors,
}: {
  prefix: string;
  defaults?: Partial<PublicBankAccount>;
  fieldErrors?: Record<string, string>;
}) {
  return (
    <div className="grid gap-3 md:grid-cols-2">
      <Field id={`${prefix}-label`} label="Label" error={fieldErrors?.label}>
        <Input
          id={`${prefix}-label`}
          name="label"
          required
          maxLength={80}
          defaultValue={defaults?.label ?? ""}
          placeholder="Primary, USD, PKR wallet…"
        />
      </Field>
      <Field id={`${prefix}-bankAccountName`} label="Account name" error={fieldErrors?.bankAccountName}>
        <Input
          id={`${prefix}-bankAccountName`}
          name="bankAccountName"
          maxLength={120}
          defaultValue={defaults?.bankAccountName ?? ""}
        />
      </Field>
      <Field id={`${prefix}-bankName`} label="Bank name" error={fieldErrors?.bankName}>
        <Input id={`${prefix}-bankName`} name="bankName" maxLength={120} defaultValue={defaults?.bankName ?? ""} />
      </Field>
      <Field id={`${prefix}-bankAccountNumber`} label="Account number" error={fieldErrors?.bankAccountNumber}>
        <Input
          id={`${prefix}-bankAccountNumber`}
          name="bankAccountNumber"
          maxLength={64}
          defaultValue={defaults?.bankAccountNumber ?? ""}
          autoComplete="off"
        />
      </Field>
      <Field id={`${prefix}-bankIban`} label="IBAN" error={fieldErrors?.bankIban}>
        <Input
          id={`${prefix}-bankIban`}
          name="bankIban"
          maxLength={64}
          defaultValue={defaults?.bankIban ?? ""}
          autoComplete="off"
        />
      </Field>
      <Field id={`${prefix}-bankSwiftOrBic`} label="SWIFT / BIC" error={fieldErrors?.bankSwiftOrBic}>
        <Input
          id={`${prefix}-bankSwiftOrBic`}
          name="bankSwiftOrBic"
          maxLength={32}
          defaultValue={defaults?.bankSwiftOrBic ?? ""}
          autoComplete="off"
        />
      </Field>
      <label className="flex items-center gap-2 text-sm md:col-span-2">
        <input type="checkbox" name="isDefault" value="1" defaultChecked={defaults?.isDefault} />
        Default for new invoices
      </label>
    </div>
  );
}

function CreateBankAccountForm() {
  const [state, action, pending] = useActionState(createBankAccountAction, initial);
  useEffect(() => {
    if (state.fieldErrors) focusFirstInvalidField(state.fieldErrors);
  }, [state.fieldErrors]);

  return (
    <form action={action} className="grid gap-3 rounded-[var(--radius-md)] border border-line p-3" noValidate>
      <p className="text-sm font-medium">Add bank account</p>
      {state.error ? <Alert tone="danger" title={state.error} /> : null}
      {state.message ? <Alert tone="success" title={state.message} /> : null}
      <BankAccountFields prefix="create" fieldErrors={state.fieldErrors} />
      <Button type="submit" pending={pending}>
        Add account
      </Button>
    </form>
  );
}

function EditBankAccountForm({ account }: { account: PublicBankAccount }) {
  const boundUpdate = updateBankAccountAction.bind(null, account.id);
  const boundDelete = deleteBankAccountAction.bind(null, account.id);
  const [state, action, pending] = useActionState(boundUpdate, initial);
  const [deleteState, deleteAction, deleting] = useActionState(boundDelete, initial);
  useEffect(() => {
    if (state.fieldErrors) focusFirstInvalidField(state.fieldErrors);
  }, [state.fieldErrors]);

  return (
    <form action={action} className="grid gap-3 rounded-[var(--radius-md)] border border-line p-3" noValidate>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-medium">
          {account.label}
          {account.isDefault ? (
            <span className="ml-2 text-xs font-normal text-ink-muted">Default</span>
          ) : null}
        </p>
        <Button type="submit" formAction={deleteAction} variant="secondary" pending={deleting}>
          Remove
        </Button>
      </div>
      {state.error || deleteState.error ? (
        <Alert tone="danger" title={state.error ?? deleteState.error ?? "Something went wrong"} />
      ) : null}
      {state.message || deleteState.message ? (
        <Alert tone="success" title={state.message ?? deleteState.message ?? "Saved"} />
      ) : null}
      <BankAccountFields prefix={account.id} defaults={account} fieldErrors={state.fieldErrors} />
      <Button type="submit" pending={pending}>
        Save account
      </Button>
    </form>
  );
}

export function BankAccountsManager({ accounts }: { accounts: PublicBankAccount[] }) {
  return (
    <section className="grid max-w-2xl gap-3" aria-labelledby="bank-accounts-heading">
      <div>
        <h2 id="bank-accounts-heading" className="text-sm font-medium">
          Bank accounts
        </h2>
        <p className="mt-1 text-sm text-ink-muted">
          Add multiple pay-to accounts. Invoices can include one or more of these; issued PDFs keep a frozen copy.
        </p>
      </div>
      {accounts.map((account) => (
        <EditBankAccountForm key={account.id} account={account} />
      ))}
      <CreateBankAccountForm />
    </section>
  );
}
