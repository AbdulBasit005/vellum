import {
  bankPaymentFromRow,
  primaryBankFromAccounts,
  resolveInvoiceBankAccounts,
  type BankPaymentDetails,
  type LabeledBankPayment,
} from "@/lib/bank-payment";

export type InvoiceLineSnapshot = {
  description: string;
  quantityMilli: number;
  unitPriceCents: number;
  lineCents: number;
};

export type InvoiceSnapshot = {
  invoiceId: string;
  version: number;
  number: string;
  currency: string;
  subtotalCents: number;
  discountCents: number;
  taxBps: number;
  taxLabel: string | null;
  taxCents: number;
  totalCents: number;
  notes: string | null;
  paymentTerms: string | null;
  bankPayment: BankPaymentDetails;
  bankAccounts: LabeledBankPayment[];
  clientName: string;
  clientCompany: string | null;
  clientEmail: string | null;
  organizationName: string;
  contractId: string | null;
  contractTitle: string | null;
  dueAt: Date | null;
  issuedAt: Date;
  generatedAt: Date;
  lines: InvoiceLineSnapshot[];
};

export function snapshotFromVersion(row: {
  invoiceId: string;
  version: number;
  number: string;
  currency: string;
  subtotalCents: number;
  discountCents: number;
  taxBps: number;
  taxLabel: string | null;
  taxCents: number;
  totalCents: number;
  notes: string | null;
  paymentTerms: string | null;
  bankName?: string | null;
  bankAccountName?: string | null;
  bankAccountNumber?: string | null;
  bankIban?: string | null;
  bankSwiftOrBic?: string | null;
  bankAccountsJson?: string | null;
  clientName: string;
  clientCompany: string | null;
  clientEmail: string | null;
  organizationName: string;
  contractId: string | null;
  contractTitle: string | null;
  dueAt: Date | null;
  issuedAt: Date;
  generatedAt: Date;
  lineItemsJson: string;
}): InvoiceSnapshot {
  const parsed: unknown = JSON.parse(row.lineItemsJson);
  const lines = Array.isArray(parsed) ? parsed.filter(isLineSnapshot) : [];
  const bankAccounts = resolveInvoiceBankAccounts(row);
  return {
    invoiceId: row.invoiceId,
    version: row.version,
    number: row.number,
    currency: row.currency,
    subtotalCents: row.subtotalCents,
    discountCents: row.discountCents,
    taxBps: row.taxBps,
    taxLabel: row.taxLabel,
    taxCents: row.taxCents,
    totalCents: row.totalCents,
    notes: row.notes,
    paymentTerms: row.paymentTerms,
    bankPayment: primaryBankFromAccounts(bankAccounts) ?? bankPaymentFromRow(row),
    bankAccounts,
    clientName: row.clientName,
    clientCompany: row.clientCompany,
    clientEmail: row.clientEmail,
    organizationName: row.organizationName,
    contractId: row.contractId,
    contractTitle: row.contractTitle,
    dueAt: row.dueAt,
    issuedAt: row.issuedAt,
    generatedAt: row.generatedAt,
    lines,
  };
}

function isLineSnapshot(value: unknown): value is InvoiceLineSnapshot {
  if (!value || typeof value !== "object") return false;
  const row = value as Record<string, unknown>;
  return (
    typeof row.description === "string" &&
    typeof row.quantityMilli === "number" &&
    typeof row.unitPriceCents === "number" &&
    typeof row.lineCents === "number"
  );
}
