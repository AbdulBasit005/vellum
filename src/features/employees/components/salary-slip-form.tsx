"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { createSalarySlipAction } from "@/features/employees/actions";
import { EMPLOYEE_CURRENCIES, SALARY_LINE_KINDS } from "@/features/employees/schema";
import { centsToInput } from "@/features/contracts/money";
import type { FormState } from "@/lib/form-state";

const initial: FormState = {};

type LineDraft = {
  key: string;
  label: string;
  kind: (typeof SALARY_LINE_KINDS)[number];
  amount: string;
};

function newLine(overrides?: Partial<LineDraft>): LineDraft {
  return {
    key: crypto.randomUUID(),
    label: "",
    kind: "commission",
    amount: "",
    ...overrides,
  };
}

export function CreateSalarySlipForm({
  employeeId,
  defaultCurrency,
  defaultBasicCents,
  cancelHref,
}: {
  employeeId: string;
  defaultCurrency: string;
  defaultBasicCents?: number | null;
  cancelHref: string;
}) {
  const bound = createSalarySlipAction.bind(null, employeeId);
  const [state, action, pending] = useActionState(bound, initial);
  const [lines, setLines] = useState<LineDraft[]>([newLine()]);

  return (
    <form action={action} className="grid max-w-2xl gap-4">
      {state.error ? <Alert tone="danger" title={state.error} /> : null}
      <div className="grid gap-4 md:grid-cols-2">
        <Field id="periodStart" label="Period start" error={state.fieldErrors?.periodStart}>
          <Input id="periodStart" name="periodStart" type="date" required />
        </Field>
        <Field id="periodEnd" label="Period end" error={state.fieldErrors?.periodEnd}>
          <Input id="periodEnd" name="periodEnd" type="date" required />
        </Field>
        <Field id="basicCents" label="Basic pay" error={state.fieldErrors?.basicCents} hint="Optional if pay is commission-only.">
          <Input
            id="basicCents"
            name="basicCents"
            inputMode="decimal"
            placeholder="0.00"
            defaultValue={defaultBasicCents != null ? centsToInput(defaultBasicCents) : ""}
          />
        </Field>
        <Field id="currency" label="Currency" error={state.fieldErrors?.currency}>
          <Select id="currency" name="currency" defaultValue={defaultCurrency}>
            {EMPLOYEE_CURRENCIES.map((currency) => (
              <option key={currency} value={currency}>
                {currency}
              </option>
            ))}
          </Select>
        </Field>
        <Field id="allowancesCents" label="Other allowances" error={state.fieldErrors?.allowancesCents}>
          <Input
            id="allowancesCents"
            name="allowancesCents"
            inputMode="decimal"
            placeholder="0.00"
            defaultValue=""
          />
        </Field>
        <Field id="deductionsCents" label="Other deductions" error={state.fieldErrors?.deductionsCents}>
          <Input
            id="deductionsCents"
            name="deductionsCents"
            inputMode="decimal"
            placeholder="0.00"
            defaultValue=""
          />
        </Field>
      </div>

      <fieldset className="grid gap-3">
        <legend className="text-sm font-medium">Custom pay lines</legend>
        <p className="text-sm text-ink-muted">
          Add commissions, bonuses, or named deductions. These roll into gross and net on the issued slip.
        </p>
        <ul className="grid gap-2">
          {lines.map((line, index) => (
            <li key={line.key} className="grid gap-2 rounded-[var(--radius-md)] border border-line p-3 md:grid-cols-[1fr_8rem_8rem_auto]">
              <Field id={`lineLabel-${line.key}`} label={index === 0 ? "Label" : " "} error={state.fieldErrors?.[`lines.${index}.label`]}>
                <Input
                  id={`lineLabel-${line.key}`}
                  name="lineLabel"
                  maxLength={80}
                  placeholder="Sales commission"
                  value={line.label}
                  onChange={(event) =>
                    setLines((current) =>
                      current.map((row) =>
                        row.key === line.key ? { ...row, label: event.target.value } : row,
                      ),
                    )
                  }
                />
              </Field>
              <Field id={`lineKind-${line.key}`} label={index === 0 ? "Type" : " "}>
                <Select
                  id={`lineKind-${line.key}`}
                  name="lineKind"
                  value={line.kind}
                  onChange={(event) =>
                    setLines((current) =>
                      current.map((row) =>
                        row.key === line.key
                          ? { ...row, kind: event.target.value as LineDraft["kind"] }
                          : row,
                      ),
                    )
                  }
                >
                  <option value="commission">Commission</option>
                  <option value="earning">Earning</option>
                  <option value="deduction">Deduction</option>
                </Select>
              </Field>
              <Field id={`lineAmount-${line.key}`} label={index === 0 ? "Amount" : " "} error={state.fieldErrors?.[`lines.${index}.amountCents`]}>
                <Input
                  id={`lineAmount-${line.key}`}
                  name="lineAmount"
                  inputMode="decimal"
                  placeholder="0.00"
                  value={line.amount}
                  onChange={(event) =>
                    setLines((current) =>
                      current.map((row) =>
                        row.key === line.key ? { ...row, amount: event.target.value } : row,
                      ),
                    )
                  }
                />
              </Field>
              <div className={index === 0 ? "flex items-end" : "flex items-center"}>
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => setLines((current) => current.filter((row) => row.key !== line.key))}
                  disabled={lines.length <= 1}
                >
                  Remove
                </Button>
              </div>
            </li>
          ))}
        </ul>
        <Button type="button" variant="secondary" onClick={() => setLines((current) => [...current, newLine()])}>
          Add pay line
        </Button>
      </fieldset>

      <Field id="notes" label="Notes" error={state.fieldErrors?.notes}>
        <Textarea id="notes" name="notes" rows={3} maxLength={4000} />
      </Field>
      <p className="text-sm text-ink-muted">
        Creating a slip freezes the employee name, title, and amounts. Later profile edits do not
        change issued slips.
      </p>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={pending}>
          Create salary slip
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
