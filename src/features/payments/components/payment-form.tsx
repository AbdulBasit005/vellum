"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { recordPaymentAction } from "@/features/payments/actions";
import { outstandingCents } from "@/features/payments/ledger";
import { PAYMENT_METHODS } from "@/features/payments/schema";
import { paymentMethodLabel } from "@/features/payments/status";
import { parseMoneyCents } from "@/features/invoices/money";
import type { FormState } from "@/lib/form-state";
import { formatDateInput, formatMoney } from "@/lib/format";

type InvoiceOption = {
  id: string;
  number: string;
  currency: string;
  totalCents: number;
  paidCents: number;
  client: { name: string } | null;
};

const initial: FormState = {};

export function RecordPaymentForm({
  invoices,
  defaultInvoiceId,
}: {
  invoices: InvoiceOption[];
  defaultInvoiceId?: string;
}) {
  const [state, action, pending] = useActionState(recordPaymentAction, initial);
  const [invoiceId, setInvoiceId] = useState(defaultInvoiceId ?? invoices[0]?.id ?? "");
  const [amount, setAmount] = useState("");
  const selected = invoices.find((invoice) => invoice.id === invoiceId);
  const remaining = selected ? outstandingCents(selected.totalCents, selected.paidCents) : 0;
  const amountCents = parseMoneyCents(amount);
  const remainingAfter =
    selected && amountCents != null
      ? outstandingCents(selected.totalCents, selected.paidCents + amountCents)
      : null;

  return (
    <form action={action} className="grid max-w-xl gap-4">
      {state.error ? <Alert tone="danger" title={state.error} /> : null}
      <p className="text-sm text-ink-muted">
        Payments are recorded by this organization. Nothing is charged automatically.
      </p>
      <Field id="invoiceId" label="Invoice" error={state.fieldErrors?.invoiceId}>
        <Select
          id="invoiceId"
          name="invoiceId"
          required
          value={invoiceId}
          onChange={(event) => {
            setInvoiceId(event.target.value);
            setAmount("");
          }}
        >
          <option value="" disabled>
            Select an invoice…
          </option>
          {invoices.map((invoice) => (
            <option key={invoice.id} value={invoice.id}>
              {invoice.number}
              {invoice.client ? ` · ${invoice.client.name}` : ""} ·{" "}
              {formatMoney(outstandingCents(invoice.totalCents, invoice.paidCents), invoice.currency)} due
            </option>
          ))}
        </Select>
      </Field>
      {selected ? (
        <dl className="grid gap-2 border border-line bg-paper-sunken p-3 text-sm">
          <div className="flex justify-between gap-3">
            <dt className="text-ink-muted">Invoice total</dt>
            <dd className="tabular">{formatMoney(selected.totalCents, selected.currency)}</dd>
          </div>
          <div className="flex justify-between gap-3">
            <dt className="text-ink-muted">Recorded</dt>
            <dd className="tabular">{formatMoney(selected.paidCents, selected.currency)}</dd>
          </div>
          <div className="flex justify-between gap-3 font-medium">
            <dt>Outstanding</dt>
            <dd className="tabular">{formatMoney(remaining, selected.currency)}</dd>
          </div>
        </dl>
      ) : null}
      <input type="hidden" name="currency" value={selected?.currency ?? ""} />
      <div className="grid gap-4 md:grid-cols-2">
        <Field id="amount" label="Amount" hint="Cannot exceed the outstanding balance." error={state.fieldErrors?.amount}>
          <Input
            id="amount"
            name="amount"
            inputMode="decimal"
            required
            placeholder="0.00"
            value={amount}
            onChange={(event) => setAmount(event.target.value)}
          />
        </Field>
        <Field id="receivedAt" label="Payment date" error={state.fieldErrors?.receivedAt}>
          <Input
            id="receivedAt"
            name="receivedAt"
            type="date"
            required
            defaultValue={formatDateInput(new Date())}
          />
        </Field>
        <Field id="method" label="Method" error={state.fieldErrors?.method}>
          <Select id="method" name="method" required defaultValue="BANK_TRANSFER">
            {PAYMENT_METHODS.map((method) => (
              <option key={method} value={method}>
                {paymentMethodLabel(method)}
              </option>
            ))}
          </Select>
        </Field>
        <Field id="reference" label="External reference" error={state.fieldErrors?.reference}>
          <Input id="reference" name="reference" maxLength={80} />
        </Field>
      </div>
      {remainingAfter != null && selected ? (
        <p className="text-sm text-ink-muted">
          After this payment, outstanding would be{" "}
          <span className="tabular">{formatMoney(remainingAfter, selected.currency)}</span>.
        </p>
      ) : null}
      <Field id="notes" label="Notes" error={state.fieldErrors?.notes}>
        <Textarea id="notes" name="notes" rows={3} maxLength={2000} />
      </Field>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" pending={pending}>
          {pending ? "Recording…" : "Record payment"}
        </Button>
        <Link
          href={selected ? `/invoices/${selected.id}` : "/payments"}
          className="inline-flex h-10 items-center rounded-[var(--radius-md)] border border-line bg-paper-raised px-3 text-sm font-medium hover:border-line-strong"
        >
          Cancel
        </Link>
      </div>
    </form>
  );
}
