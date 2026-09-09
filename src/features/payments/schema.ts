import { z } from "zod";
import { INVOICE_CURRENCIES } from "@/features/invoices/schema";
import { parseMoneyCents } from "@/features/invoices/money";

export const PAYMENT_METHODS = ["BANK_TRANSFER", "CARD", "CASH", "CHECK", "OTHER"] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export const PAYMENT_STATUSES = ["RECORDED", "REVERSED"] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

export const PAYMENT_SORTS = ["received", "amount", "number"] as const;
export type PaymentSort = (typeof PAYMENT_SORTS)[number];

export const PAGE_SIZE = 20;

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((value) => value || undefined);

const requiredDate = z
  .string()
  .trim()
  .refine((value) => /^\d{4}-\d{2}-\d{2}$/.test(value), "Enter a valid date.")
  .transform((value) => new Date(`${value}T00:00:00.000Z`));

const amountField = z.union([z.string(), z.number()]).transform((value, ctx) => {
  if (value === undefined || value === "") {
    ctx.addIssue({ code: "custom", message: "Enter a payment amount." });
    return z.NEVER;
  }
  if (typeof value === "number") {
    if (!Number.isInteger(value) || value <= 0) {
      ctx.addIssue({ code: "custom", message: "Enter a payment greater than zero." });
      return z.NEVER;
    }
    return value;
  }
  const cents = parseMoneyCents(value);
  if (cents == null || cents <= 0) {
    ctx.addIssue({ code: "custom", message: "Enter a payment greater than zero." });
    return z.NEVER;
  }
  return cents;
});

export const paymentInputSchema = z.object({
  invoiceId: z.string().trim().min(1, "Select an invoice."),
  amount: amountField,
  currency: z.enum(INVOICE_CURRENCIES).optional(),
  method: z.enum(PAYMENT_METHODS),
  receivedAt: requiredDate,
  reference: optionalText(80),
  notes: optionalText(2000),
});

export const paymentReverseSchema = z.object({
  reason: optionalText(500),
});

export const paymentListQuerySchema = z.object({
  q: z.string().trim().max(120).optional().default(""),
  status: z.enum(["all", ...PAYMENT_STATUSES]).optional().default("all"),
  sort: z.enum(PAYMENT_SORTS).optional().default("received"),
  dir: z.enum(["asc", "desc"]).optional().default("desc"),
  page: z.coerce.number().int().min(1).optional().default(1),
  invoiceId: z.string().trim().optional(),
  clientId: z.string().trim().optional(),
});

export type PaymentInput = z.infer<typeof paymentInputSchema>;
export type PaymentListQuery = z.infer<typeof paymentListQuerySchema>;
