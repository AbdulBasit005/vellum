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
import { parseMoneyCents } from "@/features/invoices/money";
import {
  createQuotationAction,
  updateDraftQuotationAction,
} from "@/features/quotations/actions";
import { calculateQuotationTotals } from "@/features/quotations/money";
import { QUOTATION_CURRENCIES } from "@/features/quotations/schema";
import type { FormState } from "@/lib/form-state";
import { formatDateInput, formatMoney } from "@/lib/format";

type ClientOption = { id: string; name: string; company: string | null };

type PackageDraft = {
  key: string;
  title: string;
  quantity: string;
  unitLabel: string;
  unitPrice: string;
  note: string;
  objective: string;
};

type ServiceDraft = {
  key: string;
  name: string;
  description: string;
};

type Values = {
  clientId?: string | null;
  title?: string | null;
  subject?: string | null;
  introBody?: string | null;
  closingBody?: string | null;
  recipientTitle?: string | null;
  signatoryName?: string | null;
  signatoryTitle?: string | null;
  currency?: string | null;
  validUntil?: Date | string | null;
  serviceChargeCents?: number | null;
  servicesTitle?: string | null;
  servicesIntro?: string | null;
  packages?: Array<{
    title: string;
    quantity: number;
    unitLabel: string;
    unitPriceCents: number;
    note?: string;
    objective?: string;
  }>;
  services?: Array<{ name: string; description?: string }>;
  terms?: string[];
};

const initial: FormState = {};

function newPackage(overrides?: Partial<PackageDraft>): PackageDraft {
  return {
    key: crypto.randomUUID(),
    title: "",
    quantity: "1",
    unitLabel: "ads",
    unitPrice: "",
    note: "",
    objective: "",
    ...overrides,
  };
}

function newService(overrides?: Partial<ServiceDraft>): ServiceDraft {
  return {
    key: crypto.randomUUID(),
    name: "",
    description: "",
    ...overrides,
  };
}

export function CreateQuotationForm({
  clients,
  suggestedNumber,
  defaultClientId,
  defaultCurrency,
}: {
  clients: ClientOption[];
  suggestedNumber: string;
  defaultClientId?: string;
  defaultCurrency?: string;
}) {
  const [state, action, pending] = useActionState(createQuotationAction, initial);
  return (
    <QuotationFields
      state={state}
      action={action}
      pending={pending}
      clients={clients}
      suggestedNumber={suggestedNumber}
      defaultClientId={defaultClientId}
      defaultCurrency={defaultCurrency}
      submitLabel="Create Quotation"
      cancelHref="/quotations"
    />
  );
}

export function EditQuotationForm({
  quotationId,
  values,
  clients,
}: {
  quotationId: string;
  values: Values;
  clients: ClientOption[];
}) {
  const bound = updateDraftQuotationAction.bind(null, quotationId);
  const [state, action, pending] = useActionState(bound, initial);
  return (
    <QuotationFields
      state={state}
      action={action}
      pending={pending}
      values={values}
      clients={clients}
      cancelHref={`/quotations/${quotationId}`}
      submitLabel="Save draft"
    />
  );
}

function QuotationFields({
  state,
  action,
  pending,
  values,
  clients,
  suggestedNumber,
  defaultClientId,
  defaultCurrency,
  cancelHref,
  submitLabel,
}: {
  state: FormState;
  action: (payload: FormData) => void;
  pending: boolean;
  values?: Values;
  clients: ClientOption[];
  suggestedNumber?: string;
  defaultClientId?: string;
  defaultCurrency?: string;
  cancelHref: string;
  submitLabel: string;
}) {
  const [clientId, setClientId] = useState(values?.clientId ?? defaultClientId ?? "");
  const [currency, setCurrency] = useState(values?.currency ?? defaultCurrency ?? "USD");
  const [serviceCharge, setServiceCharge] = useState(centsToInput(values?.serviceChargeCents) || "");
  const [packages, setPackages] = useState<PackageDraft[]>(() =>
    values?.packages?.length
      ? values.packages.map((pkg) =>
          newPackage({
            title: pkg.title,
            quantity: String(pkg.quantity),
            unitLabel: pkg.unitLabel,
            unitPrice: centsToInput(pkg.unitPriceCents),
            note: pkg.note ?? "",
            objective: pkg.objective ?? "",
          }),
        )
      : [newPackage()],
  );
  const [services, setServices] = useState<ServiceDraft[]>(() =>
    values?.services?.length
      ? values.services.map((service) =>
          newService({
            name: service.name,
            description: service.description ?? "",
          }),
        )
      : [],
  );

  const preview = useMemo(() => {
    try {
      const parsedPackages = packages.map((pkg) => {
        const quantity = Number.parseInt(pkg.quantity.trim(), 10);
        const unitPriceCents = parseMoneyCents(pkg.unitPrice) ?? 0;
        return {
          title: pkg.title || "Package",
          quantity: Number.isInteger(quantity) && quantity > 0 ? quantity : 0,
          unitLabel: pkg.unitLabel || "unit",
          unitPriceCents,
        };
      });
      const serviceChargeCents = parseMoneyCents(serviceCharge) ?? 0;
      return calculateQuotationTotals({
        packages: parsedPackages,
        serviceChargeCents,
      });
    } catch {
      return null;
    }
  }, [packages, serviceCharge]);

  return (
    <form action={action} className="grid min-w-0 gap-5">
      {state.error ? <Alert tone="danger" title={state.error} /> : null}

      <section className="grid gap-3 border border-line bg-paper-raised p-4 md:grid-cols-2">
        <Field id="clientId" label="Client" error={state.fieldErrors?.clientId}>
          <Select
            id="clientId"
            name="clientId"
            value={clientId}
            onChange={(event) => setClientId(event.target.value)}
            required
          >
            <option value="">Select a client…</option>
            {clients.map((client) => (
              <option key={client.id} value={client.id}>
                {client.name}
                {client.company ? ` · ${client.company}` : ""}
              </option>
            ))}
          </Select>
        </Field>
        <Field id="currency" label="Currency" error={state.fieldErrors?.currency}>
          <Select
            id="currency"
            name="currency"
            value={currency}
            onChange={(event) => setCurrency(event.target.value)}
          >
            {QUOTATION_CURRENCIES.map((code) => (
              <option key={code} value={code}>
                {code}
              </option>
            ))}
          </Select>
        </Field>
        <div className="md:col-span-2">
          <Field id="title" label="Title" error={state.fieldErrors?.title}>
            <Input id="title" name="title" defaultValue={values?.title ?? ""} maxLength={200} required />
          </Field>
        </div>
        <div className="md:col-span-2">
          <Field id="subject" label="Subject" error={state.fieldErrors?.subject}>
            <Input id="subject" name="subject" defaultValue={values?.subject ?? ""} maxLength={300} />
          </Field>
        </div>
        <Field id="recipientTitle" label="Recipient title" error={state.fieldErrors?.recipientTitle}>
          <Input
            id="recipientTitle"
            name="recipientTitle"
            defaultValue={values?.recipientTitle ?? ""}
            placeholder="e.g. Dear Sir / Madam"
            maxLength={120}
          />
        </Field>
        <Field id="validUntil" label="Valid until" error={state.fieldErrors?.validUntil}>
          <Input
            id="validUntil"
            name="validUntil"
            type="date"
            defaultValue={values?.validUntil ? formatDateInput(values.validUntil) : ""}
          />
        </Field>
        {suggestedNumber ? (
          <p className="md:col-span-2 text-sm text-ink-muted">
            Next number: <span className="tabular">{suggestedNumber}</span>
          </p>
        ) : null}
      </section>

      <section className="grid gap-3 border border-line bg-paper-raised p-4">
        <Field id="introBody" label="Introduction" error={state.fieldErrors?.introBody}>
          <Textarea
            id="introBody"
            name="introBody"
            defaultValue={values?.introBody ?? ""}
            rows={5}
            maxLength={8000}
          />
        </Field>
        <Field id="closingBody" label="Closing" error={state.fieldErrors?.closingBody}>
          <Textarea
            id="closingBody"
            name="closingBody"
            defaultValue={values?.closingBody ?? ""}
            rows={3}
            maxLength={4000}
          />
        </Field>
      </section>

      <section className="grid gap-3 border border-line bg-paper-raised p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-serif text-lg">Ad packages</h3>
          <Button
            type="button"
            variant="secondary"
            onClick={() => setPackages((current) => [...current, newPackage()])}
          >
            Add package
          </Button>
        </div>
        {state.fieldErrors?.packages ? (
          <Alert tone="danger" title={state.fieldErrors.packages} />
        ) : null}
        <ul className="grid gap-3">
          {packages.map((pkg, index) => (
            <li key={pkg.key} className="grid gap-2 border border-line p-3 md:grid-cols-2">
              <div className="md:col-span-2">
                <Field id={`packageTitle-${pkg.key}`} label={`Package ${index + 1} title`}>
                  <Input
                    id={`packageTitle-${pkg.key}`}
                    name="packageTitle"
                    value={pkg.title}
                    onChange={(event) =>
                      setPackages((current) =>
                        current.map((row) =>
                          row.key === pkg.key ? { ...row, title: event.target.value } : row,
                        ),
                      )
                    }
                    maxLength={200}
                    required
                  />
                </Field>
              </div>
              <Field id={`packageQuantity-${pkg.key}`} label="Quantity">
                <Input
                  id={`packageQuantity-${pkg.key}`}
                  name="packageQuantity"
                  inputMode="numeric"
                  value={pkg.quantity}
                  onChange={(event) =>
                    setPackages((current) =>
                      current.map((row) =>
                        row.key === pkg.key ? { ...row, quantity: event.target.value } : row,
                      ),
                    )
                  }
                  required
                />
              </Field>
              <Field id={`packageUnitLabel-${pkg.key}`} label="Unit label">
                <Input
                  id={`packageUnitLabel-${pkg.key}`}
                  name="packageUnitLabel"
                  value={pkg.unitLabel}
                  onChange={(event) =>
                    setPackages((current) =>
                      current.map((row) =>
                        row.key === pkg.key ? { ...row, unitLabel: event.target.value } : row,
                      ),
                    )
                  }
                  maxLength={40}
                  required
                />
              </Field>
              <Field id={`packageUnitPrice-${pkg.key}`} label="Unit price">
                <Input
                  id={`packageUnitPrice-${pkg.key}`}
                  name="packageUnitPrice"
                  inputMode="decimal"
                  value={pkg.unitPrice}
                  onChange={(event) =>
                    setPackages((current) =>
                      current.map((row) =>
                        row.key === pkg.key ? { ...row, unitPrice: event.target.value } : row,
                      ),
                    )
                  }
                  required
                />
              </Field>
              <Field id={`packageObjective-${pkg.key}`} label="Objective">
                <Input
                  id={`packageObjective-${pkg.key}`}
                  name="packageObjective"
                  value={pkg.objective}
                  onChange={(event) =>
                    setPackages((current) =>
                      current.map((row) =>
                        row.key === pkg.key ? { ...row, objective: event.target.value } : row,
                      ),
                    )
                  }
                  maxLength={500}
                />
              </Field>
              <div className="md:col-span-2">
                <Field id={`packageNote-${pkg.key}`} label="Note">
                  <Textarea
                    id={`packageNote-${pkg.key}`}
                    name="packageNote"
                    value={pkg.note}
                    onChange={(event) =>
                      setPackages((current) =>
                        current.map((row) =>
                          row.key === pkg.key ? { ...row, note: event.target.value } : row,
                        ),
                      )
                    }
                    rows={2}
                    maxLength={500}
                  />
                </Field>
              </div>
              {packages.length > 1 ? (
                <div className="md:col-span-2">
                  <button
                    type="button"
                    className="text-sm text-ink-muted hover:text-ink hover:underline"
                    onClick={() =>
                      setPackages((current) => current.filter((row) => row.key !== pkg.key))
                    }
                  >
                    Remove package
                  </button>
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      </section>

      <section className="grid gap-3 border border-line bg-paper-raised p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-serif text-lg">Services</h3>
          <Button
            type="button"
            variant="secondary"
            onClick={() => setServices((current) => [...current, newService()])}
          >
            Add service
          </Button>
        </div>
        <Field id="servicesTitle" label="Services section title" error={state.fieldErrors?.servicesTitle}>
          <Input
            id="servicesTitle"
            name="servicesTitle"
            defaultValue={values?.servicesTitle ?? ""}
            placeholder="Services included"
            maxLength={200}
          />
        </Field>
        <Field id="servicesIntro" label="Services intro" error={state.fieldErrors?.servicesIntro}>
          <Textarea
            id="servicesIntro"
            name="servicesIntro"
            defaultValue={values?.servicesIntro ?? ""}
            rows={2}
            maxLength={2000}
          />
        </Field>
        {services.length === 0 ? (
          <p className="text-sm text-ink-muted">Optional. Add included services as a list.</p>
        ) : (
          <ul className="grid gap-3">
            {services.map((service) => (
              <li key={service.key} className="grid gap-2 border border-line p-3">
                <Field id={`serviceName-${service.key}`} label="Service name">
                  <Input
                    id={`serviceName-${service.key}`}
                    name="serviceName"
                    value={service.name}
                    onChange={(event) =>
                      setServices((current) =>
                        current.map((row) =>
                          row.key === service.key ? { ...row, name: event.target.value } : row,
                        ),
                      )
                    }
                    maxLength={200}
                  />
                </Field>
                <Field id={`serviceDescription-${service.key}`} label="Description">
                  <Textarea
                    id={`serviceDescription-${service.key}`}
                    name="serviceDescription"
                    value={service.description}
                    onChange={(event) =>
                      setServices((current) =>
                        current.map((row) =>
                          row.key === service.key
                            ? { ...row, description: event.target.value }
                            : row,
                        ),
                      )
                    }
                    rows={2}
                    maxLength={2000}
                  />
                </Field>
                <button
                  type="button"
                  className="justify-self-start text-sm text-ink-muted hover:text-ink hover:underline"
                  onClick={() =>
                    setServices((current) => current.filter((row) => row.key !== service.key))
                  }
                >
                  Remove service
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="grid gap-3 border border-line bg-paper-raised p-4 md:grid-cols-2">
        <Field id="serviceCharge" label="Service charge" error={state.fieldErrors?.serviceCharge}>
          <Input
            id="serviceCharge"
            name="serviceCharge"
            inputMode="decimal"
            value={serviceCharge}
            onChange={(event) => setServiceCharge(event.target.value)}
          />
        </Field>
        <div className="grid content-end gap-1 text-sm">
          <p className="text-ink-muted">
            Subtotal:{" "}
            <span className="tabular text-ink">
              {preview ? formatMoney(preview.subtotalCents, currency) : "—"}
            </span>
          </p>
          <p className="font-medium">
            Total:{" "}
            <span className="tabular">
              {preview ? formatMoney(preview.totalCents, currency) : "—"}
            </span>
          </p>
        </div>
        <div className="md:col-span-2">
          <Field
            id="terms"
            label="Terms"
            hint="One term per line"
            error={state.fieldErrors?.terms}
          >
            <Textarea
              id="terms"
              name="terms"
              defaultValue={values?.terms?.join("\n") ?? ""}
              rows={5}
              maxLength={8000}
            />
          </Field>
        </div>
        <Field id="signatoryName" label="Signatory name" error={state.fieldErrors?.signatoryName}>
          <Input
            id="signatoryName"
            name="signatoryName"
            defaultValue={values?.signatoryName ?? ""}
            maxLength={120}
          />
        </Field>
        <Field id="signatoryTitle" label="Signatory title" error={state.fieldErrors?.signatoryTitle}>
          <Input
            id="signatoryTitle"
            name="signatoryTitle"
            defaultValue={values?.signatoryTitle ?? ""}
            maxLength={120}
          />
        </Field>
      </section>

      <div className="flex flex-wrap items-center gap-2">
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
