import { parseSalaryLinesJson, type SalaryPayLine } from "@/features/employees/schema";

export type SalarySlipSnapshot = {
  number: string;
  periodStart: Date;
  periodEnd: Date;
  currency: string;
  basicCents: number;
  allowancesCents: number;
  deductionsCents: number;
  lines: SalaryPayLine[];
  grossCents: number;
  netCents: number;
  notes: string | null;
  employeeName: string;
  employeeTitle: string | null;
  employeeEmail: string | null;
  organizationName: string;
  issuedAt: Date;
  createdAt: Date;
};

export function slipFromRow(row: {
  number: string;
  periodStart: Date;
  periodEnd: Date;
  currency: string;
  basicCents: number;
  allowancesCents: number;
  deductionsCents: number;
  linesJson?: string | null;
  grossCents: number;
  netCents: number;
  notes: string | null;
  employeeName: string;
  employeeTitle: string | null;
  employeeEmail: string | null;
  organizationName: string;
  issuedAt: Date;
  createdAt: Date;
}): SalarySlipSnapshot {
  return {
    number: row.number,
    periodStart: row.periodStart,
    periodEnd: row.periodEnd,
    currency: row.currency,
    basicCents: row.basicCents,
    allowancesCents: row.allowancesCents,
    deductionsCents: row.deductionsCents,
    lines: parseSalaryLinesJson(row.linesJson),
    grossCents: row.grossCents,
    netCents: row.netCents,
    notes: row.notes,
    employeeName: row.employeeName,
    employeeTitle: row.employeeTitle,
    employeeEmail: row.employeeEmail,
    organizationName: row.organizationName,
    issuedAt: row.issuedAt,
    createdAt: row.createdAt,
  };
}
