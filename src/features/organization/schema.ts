import { z } from "zod";

export const ORG_CURRENCIES = [
  "USD",
  "EUR",
  "GBP",
  "CHF",
  "AED",
  "CAD",
  "AUD",
  "PKR",
  "INR",
  "SAR",
  "JPY",
  "CNY",
  "SGD",
  "NZD",
  "HKD",
  "SEK",
  "NOK",
  "DKK",
  "ZAR",
  "TRY",
  "BRL",
  "MXN",
] as const;

export const organizationSettingsSchema = z.object({
  name: z.string().trim().min(2).max(80),
  website: z
    .string()
    .trim()
    .max(200)
    .optional()
    .transform((v) => v || undefined)
    .refine((v) => !v || /^https?:\/\//i.test(v), "Website must start with http:// or https://"),
  contactEmail: z
    .string()
    .trim()
    .max(254)
    .optional()
    .transform((v) => v || undefined)
    .refine((v) => !v || z.string().email().safeParse(v).success, "Enter a valid email."),
  phone: z.string().trim().max(40).optional().transform((v) => v || undefined),
  addressLine1: z.string().trim().max(120).optional().transform((v) => v || undefined),
  addressLine2: z.string().trim().max(120).optional().transform((v) => v || undefined),
  city: z.string().trim().max(80).optional().transform((v) => v || undefined),
  region: z.string().trim().max(80).optional().transform((v) => v || undefined),
  postalCode: z.string().trim().max(24).optional().transform((v) => v || undefined),
  country: z.string().trim().max(80).optional().transform((v) => v || undefined),
  defaultCurrency: z.enum(ORG_CURRENCIES),
  timezone: z.string().trim().min(1).max(64),
  defaultPaymentTerms: z.string().trim().max(500).optional().transform((v) => v || undefined),
});

export type OrganizationSettingsInput = z.infer<typeof organizationSettingsSchema>;

export const brandingSchema = z.object({
  brandColor: z
    .string()
    .trim()
    .optional()
    .transform((value) => {
      if (!value) return undefined;
      const trimmed = value.trim();
      if (/^[0-9A-Fa-f]{6}$/.test(trimmed)) return `#${trimmed}`;
      return trimmed;
    })
    .refine((v) => !v || /^#[0-9A-Fa-f]{6}$/.test(v), "Use a hex color like #2A4638."),
});

export type BrandingInput = z.infer<typeof brandingSchema>;
