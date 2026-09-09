import { z } from "zod";

const optionalBankText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((value) => value || undefined);

/** Shared bank transfer fields for org defaults and invoice snapshots. */
export const bankPaymentFieldsSchema = z.object({
  bankName: optionalBankText(120),
  bankAccountName: optionalBankText(120),
  bankAccountNumber: optionalBankText(64),
  bankIban: optionalBankText(64),
  bankSwiftOrBic: optionalBankText(32),
});

export type BankPaymentFields = z.infer<typeof bankPaymentFieldsSchema>;

export type BankPaymentDetails = {
  bankName: string | null;
  bankAccountName: string | null;
  bankAccountNumber: string | null;
  bankIban: string | null;
  bankSwiftOrBic: string | null;
};

export type LabeledBankPayment = BankPaymentDetails & {
  label: string;
};

export const labeledBankPaymentSchema = bankPaymentFieldsSchema.extend({
  label: z.string().trim().min(1).max(80),
});

export function emptyBankPayment(): BankPaymentDetails {
  return {
    bankName: null,
    bankAccountName: null,
    bankAccountNumber: null,
    bankIban: null,
    bankSwiftOrBic: null,
  };
}

export function bankPaymentFromInput(data: BankPaymentFields): BankPaymentDetails {
  return {
    bankName: data.bankName ?? null,
    bankAccountName: data.bankAccountName ?? null,
    bankAccountNumber: data.bankAccountNumber ?? null,
    bankIban: data.bankIban ?? null,
    bankSwiftOrBic: data.bankSwiftOrBic ?? null,
  };
}

export function bankPaymentFromRow(row: Partial<BankPaymentDetails> | null | undefined): BankPaymentDetails {
  return {
    bankName: row?.bankName ?? null,
    bankAccountName: row?.bankAccountName ?? null,
    bankAccountNumber: row?.bankAccountNumber ?? null,
    bankIban: row?.bankIban ?? null,
    bankSwiftOrBic: row?.bankSwiftOrBic ?? null,
  };
}

export function hasBankPayment(details: BankPaymentDetails | null | undefined) {
  if (!details) return false;
  return Boolean(
    details.bankName ||
      details.bankAccountName ||
      details.bankAccountNumber ||
      details.bankIban ||
      details.bankSwiftOrBic,
  );
}

/** Lines for PDF / display. Account number is the primary pay-to detail. */
export function bankPaymentLines(details: BankPaymentDetails | null | undefined): string[] {
  if (!details || !hasBankPayment(details)) return [];
  const lines: string[] = [];
  if (details.bankAccountName) lines.push(`Account name: ${details.bankAccountName}`);
  if (details.bankName) lines.push(`Bank: ${details.bankName}`);
  if (details.bankAccountNumber) lines.push(`Account number: ${details.bankAccountNumber}`);
  if (details.bankIban) lines.push(`IBAN: ${details.bankIban}`);
  if (details.bankSwiftOrBic) lines.push(`SWIFT / BIC: ${details.bankSwiftOrBic}`);
  return lines;
}

export function labeledBankPaymentFromRow(row: {
  label?: string | null;
  bankName?: string | null;
  bankAccountName?: string | null;
  bankAccountNumber?: string | null;
  bankIban?: string | null;
  bankSwiftOrBic?: string | null;
}): LabeledBankPayment {
  return {
    label: (row.label ?? "Bank account").trim() || "Bank account",
    ...bankPaymentFromRow(row),
  };
}

export function serializeBankAccounts(accounts: LabeledBankPayment[]): string | null {
  const cleaned = accounts.filter((account) => hasBankPayment(account));
  if (cleaned.length === 0) return null;
  return JSON.stringify(
    cleaned.map((account) => ({
      label: account.label,
      bankName: account.bankName,
      bankAccountName: account.bankAccountName,
      bankAccountNumber: account.bankAccountNumber,
      bankIban: account.bankIban,
      bankSwiftOrBic: account.bankSwiftOrBic,
    })),
  );
}

export function parseBankAccountsJson(raw: string | null | undefined): LabeledBankPayment[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((item) => {
        if (!item || typeof item !== "object") return null;
        const row = item as Record<string, unknown>;
        const account = labeledBankPaymentFromRow({
          label: typeof row.label === "string" ? row.label : "Bank account",
          bankName: typeof row.bankName === "string" ? row.bankName : null,
          bankAccountName: typeof row.bankAccountName === "string" ? row.bankAccountName : null,
          bankAccountNumber: typeof row.bankAccountNumber === "string" ? row.bankAccountNumber : null,
          bankIban: typeof row.bankIban === "string" ? row.bankIban : null,
          bankSwiftOrBic: typeof row.bankSwiftOrBic === "string" ? row.bankSwiftOrBic : null,
        });
        return hasBankPayment(account) ? account : null;
      })
      .filter((account): account is LabeledBankPayment => account != null);
  } catch {
    return [];
  }
}

/** Prefer multi-account JSON; fall back to a single legacy bank block. */
export function resolveInvoiceBankAccounts(row: {
  bankAccountsJson?: string | null;
  bankName?: string | null;
  bankAccountName?: string | null;
  bankAccountNumber?: string | null;
  bankIban?: string | null;
  bankSwiftOrBic?: string | null;
}): LabeledBankPayment[] {
  const fromJson = parseBankAccountsJson(row.bankAccountsJson);
  if (fromJson.length > 0) return fromJson;
  const legacy = bankPaymentFromRow(row);
  return hasBankPayment(legacy) ? [labeledBankPaymentFromRow({ label: "Bank transfer", ...legacy })] : [];
}

export function primaryBankFromAccounts(accounts: LabeledBankPayment[]): BankPaymentDetails {
  const first = accounts.find((account) => hasBankPayment(account));
  return first ? bankPaymentFromRow(first) : emptyBankPayment();
}

export function bankAccountsDisplayLines(accounts: LabeledBankPayment[]): string[] {
  const lines: string[] = [];
  for (const account of accounts) {
    const detailLines = bankPaymentLines(account);
    if (detailLines.length === 0) continue;
    if (accounts.length > 1) {
      lines.push(account.label);
    }
    lines.push(...detailLines);
  }
  return lines;
}
