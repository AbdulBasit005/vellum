import { z } from "zod";
import { CONTRACT_CURRENCIES } from "@/features/contracts/schema";
import { parseMoneyCents, parsePercentToBps, parseQuantityToMilli } from "@/features/invoices/money";
import { bankPaymentFieldsSchema } from "@/lib/bank-payment";

export const INVOICE_STATUSES = [
  "DRAFT",
  "ISSUED",
  "PARTIALLY_PAID",
  "PAID",
  "OVERDUE",
  "VOID",
] as const;

export type InvoiceStatus = (typeof INVOICE_STATUSES)[number];

export const INVOICE_STORED_STATUSES = ["DRAFT", "ISSUED", "PARTIALLY_PAID", "PAID", "VOID"] as const;
export type InvoiceStoredStatus = (typeof INVOICE_STORED_STATUSES)[number];

export const INVOICE_CURRENCIES = CONTRACT_CURRENCIES;
export type InvoiceCurrency = (typeof INVOICE_CURRENCIES)[number];

export const INVOICE_SORTS = ["updated", "number", "total", "due"] as const;
export type InvoiceSort = (typeof INVOICE_SORTS)[number];

export const PAGE_SIZE = 20;

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((value) => value || undefined);

const optionalDate = z
  .string()
  .trim()
  .optional()
  .transform((value) => value || undefined)
  .refine((value) => !value || /^\d{4}-\d{2}-\d{2}$/.test(value), "Enter a valid date.")
  .transform((value) => (value ? new Date(`${value}T00:00:00.000Z`) : undefined));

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

export const invoiceLineInputSchema = z.object({
  description: z.string().trim().min(1, "Enter a line description.").max(200),
  quantity: z
    .union([z.string(), z.number()])
    .transform((value, ctx) => {
      if (typeof value === "number") {
        if (!Number.isInteger(value) || value < 0) {
          ctx.addIssue({ code: "custom", message: "Enter a valid quantity." });
          return z.NEVER;
        }
        return value;
      }
      const milli = parseQuantityToMilli(value);
      if (milli == null) {
        ctx.addIssue({ code: "custom", message: "Enter a valid quantity." });
        return z.NEVER;
      }
      return milli;
    }),
  unitPrice: moneyField("Enter a valid unit price."),
});

export const invoiceInputSchema = z.object({
  clientId: z.string().trim().min(1, "Select a client."),
  contractId: optionalText(64),
  number: optionalText(40),
  currency: z.enum(INVOICE_CURRENCIES).optional(),
  dueAt: optionalDate,
  notes: optionalText(4000),
  paymentTerms: optionalText(500),
  bankAccountIds: z.array(z.string().trim().min(1)).optional().default([]),
  bankName: bankPaymentFieldsSchema.shape.bankName,
  bankAccountName: bankPaymentFieldsSchema.shape.bankAccountName,
  bankAccountNumber: bankPaymentFieldsSchema.shape.bankAccountNumber,
  bankIban: bankPaymentFieldsSchema.shape.bankIban,
  bankSwiftOrBic: bankPaymentFieldsSchema.shape.bankSwiftOrBic,
  discount: moneyField("Enter a valid discount.", true),
  taxPercent: z
    .union([z.string(), z.number()])
    .optional()
    .transform((value, ctx) => {
      if (value === undefined || value === "") return 0;
      if (typeof value === "number") {
        if (!Number.isInteger(value) || value < 0 || value > 10_000) {
          ctx.addIssue({ code: "custom", message: "Enter a valid tax rate." });
          return z.NEVER;
        }
        return value;
      }
      const bps = parsePercentToBps(value);
      if (bps == null) {
        ctx.addIssue({ code: "custom", message: "Enter a valid tax rate (0–100%)." });
        return z.NEVER;
      }
      return bps;
    }),
  taxLabel: optionalText(40),
  lines: z.array(invoiceLineInputSchema).min(1, "Add at least one line item.").max(50),
});

export const invoiceListQuerySchema = z.object({
  q: z.string().trim().max(120).optional().default(""),
  status: z.enum(["all", ...INVOICE_STATUSES]).optional().default("all"),
  sort: z.enum(INVOICE_SORTS).optional().default("updated"),
  dir: z.enum(["asc", "desc"]).optional().default("desc"),
  page: z.coerce.number().int().min(1).optional().default(1),
  clientId: z.string().trim().optional(),
});

export type InvoiceInput = z.infer<typeof invoiceInputSchema>;
export type InvoiceListQuery = z.infer<typeof invoiceListQuerySchema>;
export type InvoiceLineInputParsed = z.infer<typeof invoiceLineInputSchema>;
