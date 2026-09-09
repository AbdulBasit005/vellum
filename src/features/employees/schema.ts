import { z } from "zod";
import { CONTRACT_CURRENCIES } from "@/features/contracts/schema";
import { parseMoneyCents } from "@/features/invoices/money";

export const EMPLOYEE_STATUSES = ["ACTIVE", "ARCHIVED"] as const;
export type EmployeeStatus = (typeof EMPLOYEE_STATUSES)[number];

export const EMPLOYEE_CURRENCIES = CONTRACT_CURRENCIES;
export type EmployeeCurrency = (typeof EMPLOYEE_CURRENCIES)[number];

export const SALARY_LINE_KINDS = ["earning", "commission", "deduction"] as const;
export type SalaryLineKind = (typeof SALARY_LINE_KINDS)[number];

export const PAGE_SIZE = 20;

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((value) => value || undefined);

const optionalEmail = z
  .string()
  .trim()
  .optional()
  .transform((value) => value || undefined)
  .pipe(z.string().email("Enter a valid email address.").optional());

const optionalDate = z
  .string()
  .trim()
  .optional()
  .transform((value) => value || undefined)
  .refine((value) => !value || /^\d{4}-\d{2}-\d{2}$/.test(value), "Enter a valid date.")
  .transform((value) => (value ? new Date(`${value}T00:00:00.000Z`) : undefined));

const requiredDate = z
  .string()
  .trim()
  .min(1, "Enter a date.")
  .refine((value) => /^\d{4}-\d{2}-\d{2}$/.test(value), "Enter a valid date.")
  .transform((value) => new Date(`${value}T00:00:00.000Z`));

function moneyField(message: string, optional = false) {
  return z
    .union([z.string(), z.number()])
    .optional()
    .transform((value, ctx) => {
      if (value === undefined || value === "") {
        if (optional) return 0;
        ctx.addIssue({ code: "custom", message });
        return z.NEVER;
      }
      if (typeof value === "number") {
        if (!Number.isInteger(value) || value < 0) {
          ctx.addIssue({ code: "custom", message });
          return z.NEVER;
        }
        return value;
      }
      const cents = parseMoneyCents(value);
      if (cents == null) {
        ctx.addIssue({ code: "custom", message });
        return z.NEVER;
      }
      return cents;
    });
}

const optionalMoney = z
  .union([z.string(), z.number()])
  .optional()
  .transform((value, ctx) => {
    if (value === undefined || value === "") return undefined;
    if (typeof value === "number") {
      if (!Number.isInteger(value) || value < 0) {
        ctx.addIssue({ code: "custom", message: "Enter a valid amount." });
        return z.NEVER;
      }
      return value;
    }
    const cents = parseMoneyCents(value);
    if (cents == null) {
      ctx.addIssue({ code: "custom", message: "Enter a valid amount." });
      return z.NEVER;
    }
    return cents;
  });

export const salaryLineInputSchema = z.object({
  label: z.string().trim().min(1, "Enter a label.").max(80),
  kind: z.enum(SALARY_LINE_KINDS),
  amountCents: moneyField("Enter a valid amount."),
});

export const employeeInputSchema = z.object({
  name: z.string().trim().min(2, "Enter the employee name.").max(120),
  email: optionalEmail,
  title: optionalText(120),
  status: z.enum(EMPLOYEE_STATUSES).optional(),
  startDate: optionalDate,
  endDate: optionalDate,
  baseSalaryCents: optionalMoney,
  currency: z.enum(EMPLOYEE_CURRENCIES).optional(),
  notes: optionalText(4000),
});

export const salarySlipInputSchema = z
  .object({
    periodStart: requiredDate,
    periodEnd: requiredDate,
    currency: z.enum(EMPLOYEE_CURRENCIES).optional(),
    basicCents: moneyField("Enter basic pay.", true),
    allowancesCents: moneyField("Enter a valid allowances amount.", true),
    deductionsCents: moneyField("Enter a valid deductions amount.", true),
    lines: z.array(salaryLineInputSchema).max(40).optional().default([]),
    notes: optionalText(4000),
  })
  .superRefine((data, ctx) => {
    if (data.periodEnd.getTime() < data.periodStart.getTime()) {
      ctx.addIssue({
        code: "custom",
        path: ["periodEnd"],
        message: "Period end must be on or after the start date.",
      });
    }
    const totals = salarySlipTotals(data);
    if (totals.deductionsCents > totals.grossCents) {
      ctx.addIssue({
        code: "custom",
        path: ["deductionsCents"],
        message: "Deductions cannot exceed earnings.",
      });
    }
    if (totals.grossCents <= 0 && totals.netCents <= 0) {
      ctx.addIssue({
        code: "custom",
        path: ["basicCents"],
        message: "Enter basic pay or at least one earning / commission line.",
      });
    }
  });

export type EmployeeInput = z.infer<typeof employeeInputSchema>;
export type SalarySlipInput = z.infer<typeof salarySlipInputSchema>;
export type SalaryLineInput = z.infer<typeof salaryLineInputSchema>;

export type SalaryPayLine = {
  label: string;
  kind: SalaryLineKind;
  amountCents: number;
};

export function salarySlipTotals(input: {
  basicCents: number;
  allowancesCents: number;
  deductionsCents: number;
  lines?: SalaryPayLine[];
}) {
  const lines = input.lines ?? [];
  const lineEarnings = lines
    .filter((line) => line.kind === "earning" || line.kind === "commission")
    .reduce((sum, line) => sum + line.amountCents, 0);
  const lineDeductions = lines
    .filter((line) => line.kind === "deduction")
    .reduce((sum, line) => sum + line.amountCents, 0);

  const allowancesCents = input.allowancesCents + lineEarnings;
  const deductionsCents = input.deductionsCents + lineDeductions;
  const grossCents = input.basicCents + allowancesCents;
  const netCents = grossCents - deductionsCents;
  return { allowancesCents, deductionsCents, grossCents, netCents };
}

export function serializeSalaryLines(lines: SalaryPayLine[]): string | null {
  if (lines.length === 0) return null;
  return JSON.stringify(lines);
}

export function parseSalaryLinesJson(raw: string | null | undefined): SalaryPayLine[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((item) => {
        if (!item || typeof item !== "object") return null;
        const row = item as Record<string, unknown>;
        const kind = row.kind;
        if (kind !== "earning" && kind !== "commission" && kind !== "deduction") return null;
        if (typeof row.label !== "string" || typeof row.amountCents !== "number") return null;
        if (!Number.isInteger(row.amountCents) || row.amountCents < 0) return null;
        return {
          label: row.label.trim() || "Line",
          kind,
          amountCents: row.amountCents,
        } satisfies SalaryPayLine;
      })
      .filter((line): line is SalaryPayLine => line != null);
  } catch {
    return [];
  }
}
