import { z } from "zod";
import { INVOICE_CURRENCIES } from "@/features/invoices/schema";
import { parseMoneyCents } from "@/features/invoices/money";

export const QUOTATION_STATUSES = [
  "DRAFT",
  "ISSUED",
  "ACCEPTED",
  "DECLINED",
  "VOID",
] as const;

export type QuotationStatus = (typeof QUOTATION_STATUSES)[number];

export const QUOTATION_CURRENCIES = INVOICE_CURRENCIES;
export type QuotationCurrency = (typeof QUOTATION_CURRENCIES)[number];

export const QUOTATION_SORTS = ["updated", "number", "total", "valid"] as const;
export type QuotationSort = (typeof QUOTATION_SORTS)[number];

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

function quantityField() {
  return z
    .union([z.string(), z.number()])
    .transform((value, ctx) => {
      if (typeof value === "number") {
        if (!Number.isInteger(value) || value < 1 || value > 1_000_000) {
          ctx.addIssue({ code: "custom", message: "Enter a valid quantity." });
          return z.NEVER;
        }
        return value;
      }
      const trimmed = value.trim();
      if (!/^\d+$/.test(trimmed)) {
        ctx.addIssue({ code: "custom", message: "Enter a valid quantity." });
        return z.NEVER;
      }
      const qty = Number.parseInt(trimmed, 10);
      if (!Number.isInteger(qty) || qty < 1 || qty > 1_000_000) {
        ctx.addIssue({ code: "custom", message: "Enter a valid quantity." });
        return z.NEVER;
      }
      return qty;
    });
}

export const quotationPackageInputSchema = z.object({
  title: z.string().trim().min(1, "Enter a package title.").max(200),
  quantity: quantityField(),
  unitLabel: z.string().trim().min(1, "Enter a unit label.").max(40),
  unitPrice: moneyField("Enter a valid unit price."),
  note: optionalText(500),
  objective: optionalText(500),
});

export const quotationServiceInputSchema = z.object({
  name: z.string().trim().min(1, "Enter a service name.").max(200),
  description: optionalText(2000),
});

export const quotationInputSchema = z.object({
  clientId: z.string().trim().min(1, "Select a client."),
  title: z.string().trim().min(1, "Enter a title.").max(200),
  subject: optionalText(300),
  introBody: optionalText(8000),
  closingBody: optionalText(4000),
  recipientTitle: optionalText(120),
  signatoryName: optionalText(120),
  signatoryTitle: optionalText(120),
  currency: z.enum(QUOTATION_CURRENCIES).optional(),
  validUntil: optionalDate,
  serviceCharge: moneyField("Enter a valid service charge.", true),
  servicesTitle: optionalText(200),
  servicesIntro: optionalText(2000),
  packages: z.array(quotationPackageInputSchema).min(1, "Add at least one package.").max(40),
  services: z.array(quotationServiceInputSchema).max(40).optional().default([]),
  terms: z
    .array(z.string().trim().min(1).max(1000))
    .max(40)
    .optional()
    .default([]),
});

export const quotationListQuerySchema = z.object({
  q: z.string().trim().max(120).optional().default(""),
  status: z.enum(["all", ...QUOTATION_STATUSES]).optional().default("all"),
  sort: z.enum(QUOTATION_SORTS).optional().default("updated"),
  dir: z.enum(["asc", "desc"]).optional().default("desc"),
  page: z.coerce.number().int().min(1).optional().default(1),
  clientId: z.string().trim().optional(),
});

export type QuotationInput = z.infer<typeof quotationInputSchema>;
export type QuotationListQuery = z.infer<typeof quotationListQuerySchema>;
export type QuotationPackageInput = z.infer<typeof quotationPackageInputSchema>;
export type QuotationServiceInput = z.infer<typeof quotationServiceInputSchema>;
