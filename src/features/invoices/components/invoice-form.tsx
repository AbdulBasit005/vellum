"use client";

import { useActionState, useMemo, useState } from "react";
import Link from "next/link";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { centsToInput } from "@/features/contracts/money";
import { createInvoiceAction, updateDraftInvoiceAction } from "@/features/invoices/actions";
import {
  bpsToPercentInput,
  calculateInvoiceTotals,
  milliToInput,
  parseMoneyCents,
  parsePercentToBps,
  parseQuantityToMilli,
} from "@/features/invoices/money";
import { INVOICE_CURRENCIES } from "@/features/invoices/schema";
import type { FormState } from "@/lib/form-state";
import { formatDateInput, formatMoney } from "@/lib/format";

type ClientOption = { id: string; name: string; company: string | null };
type ContractOption = { id: string; title: string; clientId: string | null; status: string };

type LineDraft = {
  key: string;
  description: string;
  quantity: string;
  unitPrice: string;
};

type Values = {
  clientId?: string | null;
  contractId?: string | null;
  number?: string | null;
  currency?: string | null;
  dueAt?: Date | string | null;
  notes?: string | null;
  paymentTerms?: string | null;
  bankName?: string | null;
  bankAccountName?: string | null;
  bankAccountNumber?: string | null;
  bankIban?: string | null;
  bankSwiftOrBic?: string | null;
  discountCents?: number | null;
  taxBps?: number | null;
  taxLabel?: string | null;
  lines?: Array<{
    description: string;
    quantityMilli: number;
    unitPriceCents: number;
  }>;
};

type BankDefaults = {
  currency?: string;
  paymentTerms?: string;
  bankName?: string;
  bankAccountName?: string;
  bankAccountNumber?: string;
  bankIban?: string;
  bankSwiftOrBic?: string;
};

type OrgBankAccountOption = {
  id: string;
  label: string;
  isDefault: boolean;
  bankAccountNumber?: string | null;
};

const initial: FormState = {};

function newLine(overrides?: Partial<LineDraft>): LineDraft {
  return {
    key: crypto.randomUUID(),
    description: "",
    quantity: "1",
    unitPrice: "",
    ...overrides,
  };
}

export function CreateInvoiceForm({
  clients,
  contracts,
  suggestedNumber,
  defaultClientId,
  defaults,
  orgBankAccounts = [],
}: {
  clients: ClientOption[];
  contracts: ContractOption[];
  suggestedNumber: string;
  defaultClientId?: string;
  defaults?: BankDefaults;
  orgBankAccounts?: OrgBankAccountOption[];
}) {
  const [state, action, pending] = useActionState(createInvoiceAction, initial);
  return (
    <InvoiceFields
      state={state}
      action={action}
      pending={pending}
      clients={clients}
      contracts={contracts}
      suggestedNumber={suggestedNumber}
      defaultClientId={defaultClientId}
      defaults={defaults}
      orgBankAccounts={orgBankAccounts}
      submitLabel="Create draft invoice"
      cancelHref="/invoices"
    />
  );
}

export function EditInvoiceForm({
  invoiceId,
  values,
  clients,
  contracts,
  orgBankAccounts = [],
  selectedBankAccountIds = [],
}: {
  invoiceId: string;
  values: Values;
  clients: ClientOption[];
  contracts: ContractOption[];
  orgBankAccounts?: OrgBankAccountOption[];
  selectedBankAccountIds?: string[];
}) {
  const bound = updateDraftInvoiceAction.bind(null, invoiceId);
  const [state, action, pending] = useActionState(bound, initial);
  return (
    <InvoiceFields
      state={state}
      action={action}
      pending={pending}
      values={values}
      clients={clients}
      contracts={contracts}
      orgBankAccounts={orgBankAccounts}
      selectedBankAccountIds={selectedBankAccountIds}
      cancelHref={`/invoices/${invoiceId}`}
      submitLabel="Save draft"
    />
  );
}

function InvoiceFields({
  state,
  action,
  pending,
  values,
  clients,
  contracts,
  suggestedNumber,
  defaultClientId,
  defaults,
  orgBankAccounts = [],
  selectedBankAccountIds,
  cancelHref,
  submitLabel,
}: {
  state: FormState;
  action: (payload: FormData) => void;
  pending: boolean;
  values?: Values;
  clients: ClientOption[];
  contracts: ContractOption[];
  suggestedNumber?: string;
  defaultClientId?: string;
  defaults?: BankDefaults;
  orgBankAccounts?: OrgBankAccountOption[];
  selectedBankAccountIds?: string[];
  cancelHref: string;
  submitLabel: string;
}) {
  const [clientId, setClientId] = useState(values?.clientId ?? defaultClientId ?? "");
  const [contractId, setContractId] = useState(values?.contractId ?? "");
  const [currency, setCurrency] = useState(values?.currency ?? defaults?.currency ?? "USD");
  const [discount, setDiscount] = useState(centsToInput(values?.discountCents) || "");
  const [taxPercent, setTaxPercent] = useState(
    values?.taxBps != null ? bpsToPercentInput(values.taxBps) : "",
  );
  const [lines, setLines] = useState<LineDraft[]>(() =>
    values?.lines?.length
      ? values.lines.map((line) =>
          newLine({
            description: line.description,
            quantity: milliToInput(line.quantityMilli),
            unitPrice: centsToInput(line.unitPriceCents),
          }),
        )
      : [newLine()],
  );

  const matchingContracts = contracts.filter(
    (contract) => !clientId || !contract.clientId || contract.clientId === clientId,
  );

  const preview = useMemo(() => {
    try {
      return calculateInvoiceTotals({
        lines: lines.map((line) => ({
          description: line.description || "Item",
          quantityMilli: parseQuantityToMilli(line.quantity) ?? 0,
          unitPriceCents: parseMoneyCents(line.unitPrice) ?? 0,
        })),
        discountCents: parseMoneyCents(discount) ?? 0,
        taxBps: parsePercentToBps(taxPercent) ?? 0,
      });
    } catch {
      return null;
    }
  }, [lines, discount, taxPercent]);

  return (
    <form action={action} className="grid max-w-3xl gap-4">
      {state.error ? <Alert tone="danger" title={state.error} /> : null}
      <Field id="clientId" label="Client" error={state.fieldErrors?.clientId}>
        <Select
          id="clientId"
          name="clientId"
          required
          value={clientId}
          onChange={(event) => {
            const next = event.target.value;
            setClientId(next);
            const selected = contracts.find((contract) => contract.id === contractId);
            if (selected?.clientId && selected.clientId !== next) {
              setContractId("");
            }
          }}
        >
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
      <Field
        id="contractId"
        label="Contract"
        hint="Optional. The contract must belong to this organization, and to this client if it is already assigned."
        error={state.fieldErrors?.contractId}
      >
        <Select
          id="contractId"
          name="contractId"
          value={contractId}
          disabled={!clientId}
          onChange={(event) => setContractId(event.target.value)}
        >
          <option value="">No contract</option>
          {matchingContracts.map((contract) => (
            <option key={contract.id} value={contract.id}>
              {contract.title} · {contract.status}
            </option>
          ))}
        </Select>
      </Field>
      <div className="grid gap-4 md:grid-cols-2">
        <Field
          id="number"
          label="Invoice number"
          hint={suggestedNumber ? `Leave blank to use ${suggestedNumber}.` : "Leave blank to assign the next number."}
          error={state.fieldErrors?.number}
        >
          <Input
            id="number"
            name="number"
            maxLength={40}
            defaultValue={values?.number ?? ""}
            placeholder={suggestedNumber}
          />
        </Field>
        <Field id="currency" label="Currency" error={state.fieldErrors?.currency}>
          <Select
            id="currency"
            name="currency"
            value={currency}
            onChange={(event) => setCurrency(event.target.value)}
          >
            {INVOICE_CURRENCIES.map((code) => (
              <option key={code} value={code}>
                {code}
              </option>
            ))}
          </Select>
        </Field>
        <Field id="dueAt" label="Due date" error={state.fieldErrors?.dueAt}>
          <Input
            id="dueAt"
            name="dueAt"
            type="date"
            defaultValue={values?.dueAt ? formatDateInput(values.dueAt) : ""}
          />
        </Field>
        <Field
          id="paymentTerms"
          label="Payment terms"
          error={state.fieldErrors?.paymentTerms}
        >
          <Input
            id="paymentTerms"
            name="paymentTerms"
            maxLength={500}
            defaultValue={values?.paymentTerms ?? defaults?.paymentTerms ?? ""}
            placeholder="Net 30…"
          />
        </Field>
      </div>

      <fieldset className="grid gap-3">
        <legend className="text-sm font-medium">Line items</legend>
        {state.fieldErrors?.lines ? (
          <p className="text-sm text-danger" role="alert">
            {state.fieldErrors.lines}
          </p>
        ) : null}
        <ul className="grid gap-3">
          {lines.map((line, index) => (
            <li key={line.key} className="grid gap-3 border border-line bg-paper-raised p-3">
              <Field id={`lineDescription-${line.key}`} label={`Description ${index + 1}`}>
                <Input
                  id={`lineDescription-${line.key}`}
                  name="lineDescription"
                  required
                  maxLength={200}
                  value={line.description}
                  onChange={(event) =>
                    setLines((current) =>
                      current.map((item) =>
                        item.key === line.key ? { ...item, description: event.target.value } : item,
                      ),
                    )
                  }
                />
              </Field>
              <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]">
                <Field id={`lineQuantity-${line.key}`} label="Quantity">
                  <Input
                    id={`lineQuantity-${line.key}`}
                    name="lineQuantity"
                    inputMode="decimal"
                    required
                    value={line.quantity}
                    onChange={(event) =>
                      setLines((current) =>
                        current.map((item) =>
                          item.key === line.key ? { ...item, quantity: event.target.value } : item,
                        ),
                      )
                    }
                  />
                </Field>
                <Field id={`lineUnitPrice-${line.key}`} label="Unit price">
                  <Input
                    id={`lineUnitPrice-${line.key}`}
                    name="lineUnitPrice"
                    inputMode="decimal"
                    required
                    placeholder="0.00"
                    value={line.unitPrice}
                    onChange={(event) =>
                      setLines((current) =>
                        current.map((item) =>
                          item.key === line.key ? { ...item, unitPrice: event.target.value } : item,
                        ),
                      )
                    }
                  />
                </Field>
                <div className="flex items-end">
                  <Button
                    type="button"
                    variant="secondary"
                    aria-label={`Remove line ${index + 1}`}
                    disabled={lines.length === 1}
                    onClick={() =>
                      setLines((current) =>
                        current.length === 1 ? current : current.filter((item) => item.key !== line.key),
                      )
                    }
                  >
                    Remove
                  </Button>
                </div>
              </div>
            </li>
          ))}
        </ul>
        <div>
          <Button type="button" variant="secondary" onClick={() => setLines((current) => [...current, newLine()])}>
            Add line item
          </Button>
        </div>
      </fieldset>

      <div className="grid gap-4 md:grid-cols-2">
        <Field id="discount" label="Discount" hint="Invoice-level, in this currency." error={state.fieldErrors?.discount}>
          <Input
            id="discount"
            name="discount"
            inputMode="decimal"
            placeholder="0.00"
            value={discount}
            onChange={(event) => setDiscount(event.target.value)}
          />
        </Field>
        <Field
          id="taxPercent"
          label="Tax rate"
          hint="Percent, for example 20 or 20.5. Configured on this invoice — not a jurisdictional tax engine."
          error={state.fieldErrors?.taxPercent}
        >
          <Input
            id="taxPercent"
            name="taxPercent"
            inputMode="decimal"
            placeholder="0"
            value={taxPercent}
            onChange={(event) => setTaxPercent(event.target.value)}
          />
        </Field>
        <Field
          id="taxLabel"
          label="Tax label"
          hint="Optional. VAT, GST, or another local label."
          error={state.fieldErrors?.taxLabel}
        >
          <Input id="taxLabel" name="taxLabel" maxLength={40} defaultValue={values?.taxLabel ?? ""} />
        </Field>
      </div>

      <dl className="grid gap-2 border border-line bg-paper-sunken p-3 text-sm">
        <div className="flex justify-between gap-3">
          <dt className="text-ink-muted">Subtotal</dt>
          <dd className="tabular">{preview ? formatMoney(preview.subtotalCents, currency) : "—"}</dd>
        </div>
        <div className="flex justify-between gap-3">
          <dt className="text-ink-muted">Discount</dt>
          <dd className="tabular">{preview ? formatMoney(preview.discountCents, currency) : "—"}</dd>
        </div>
        <div className="flex justify-between gap-3">
          <dt className="text-ink-muted">Tax</dt>
          <dd className="tabular">{preview ? formatMoney(preview.taxCents, currency) : "—"}</dd>
        </div>
        <div className="flex justify-between gap-3 font-medium">
          <dt>Total</dt>
          <dd className="tabular">{preview ? formatMoney(preview.totalCents, currency) : "—"}</dd>
        </div>
      </dl>

      <fieldset className="grid gap-3">
        <legend className="text-sm font-medium">Bank transfer</legend>
        <p className="text-sm text-ink-muted">
          Select one or more organization accounts to print on this invoice. You can still add a one-off account below.
        </p>
        {orgBankAccounts.length > 0 ? (
          <ul className="grid gap-2">
            {orgBankAccounts.map((account) => {
              const defaultSelected =
                selectedBankAccountIds?.includes(account.id) ||
                (!selectedBankAccountIds && account.isDefault);
              return (
                <li key={account.id}>
                  <label className="flex items-start gap-2 text-sm">
                    <input
                      type="checkbox"
                      name="bankAccountIds"
                      value={account.id}
                      defaultChecked={Boolean(defaultSelected)}
                      className="mt-1"
                    />
                    <span>
                      <span className="font-medium">{account.label}</span>
                      {account.bankAccountNumber ? (
                        <span className="block text-ink-muted">Account {account.bankAccountNumber}</span>
                      ) : null}
                    </span>
                  </label>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="text-sm text-ink-muted">
            No saved accounts yet. Add them under Settings → Organization, or enter details below.
          </p>
        )}
        <div className="grid gap-3 md:grid-cols-2">
          <Field id="bankAccountName" label="Account name (optional override)" error={state.fieldErrors?.bankAccountName}>
            <Input
              id="bankAccountName"
              name="bankAccountName"
              maxLength={120}
              defaultValue={values?.bankAccountName ?? defaults?.bankAccountName ?? ""}
              autoComplete="organization"
            />
          </Field>
          <Field id="bankName" label="Bank name" error={state.fieldErrors?.bankName}>
            <Input
              id="bankName"
              name="bankName"
              maxLength={120}
              defaultValue={values?.bankName ?? defaults?.bankName ?? ""}
            />
          </Field>
          <Field id="bankAccountNumber" label="Account number" error={state.fieldErrors?.bankAccountNumber}>
            <Input
              id="bankAccountNumber"
              name="bankAccountNumber"
              maxLength={64}
              defaultValue={values?.bankAccountNumber ?? defaults?.bankAccountNumber ?? ""}
              autoComplete="off"
            />
          </Field>
          <Field id="bankIban" label="IBAN" error={state.fieldErrors?.bankIban}>
            <Input
              id="bankIban"
              name="bankIban"
              maxLength={64}
              defaultValue={values?.bankIban ?? defaults?.bankIban ?? ""}
              autoComplete="off"
            />
          </Field>
          <Field id="bankSwiftOrBic" label="SWIFT / BIC" error={state.fieldErrors?.bankSwiftOrBic}>
            <Input
              id="bankSwiftOrBic"
              name="bankSwiftOrBic"
              maxLength={32}
              defaultValue={values?.bankSwiftOrBic ?? defaults?.bankSwiftOrBic ?? ""}
              autoComplete="off"
            />
          </Field>
        </div>
      </fieldset>

      <Field id="notes" label="Notes" error={state.fieldErrors?.notes}>
        <Textarea id="notes" name="notes" rows={4} maxLength={4000} defaultValue={values?.notes ?? ""} />
      </Field>

      <div className="flex flex-wrap gap-2">
        <Button type="submit" pending={pending}>
          {pending ? "Saving…" : submitLabel}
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
