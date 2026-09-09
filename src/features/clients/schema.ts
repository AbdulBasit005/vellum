import { z } from "zod";

export const CLIENT_STATUSES = ["ACTIVE", "ARCHIVED"] as const;
export type ClientStatus = (typeof CLIENT_STATUSES)[number];

export const PAGE_SIZE = 20;

const optionalText = z
  .string()
  .trim()
  .max(200)
  .optional()
  .transform((value) => value || undefined);

const optionalEmail = z
  .string()
  .trim()
  .optional()
  .transform((value) => value || undefined)
  .pipe(z.string().email("Enter a valid email address.").optional());

export const clientInputSchema = z.object({
  name: z.string().trim().min(2, "Enter the client name.").max(120),
  company: optionalText,
  email: optionalEmail,
  phone: optionalText,
  addressLine1: optionalText,
  addressLine2: optionalText,
  city: optionalText,
  region: optionalText,
  postalCode: optionalText,
  country: optionalText,
  notes: z
    .string()
    .trim()
    .max(2000)
    .optional()
    .transform((value) => value || undefined),
  status: z.enum(CLIENT_STATUSES).optional(),
});

export const clientContactSchema = z.object({
  name: z.string().trim().min(2, "Enter the contact name.").max(80),
  email: optionalEmail,
  phone: optionalText,
  title: optionalText,
  isPrimary: z.boolean().optional(),
});

export const clientNoteSchema = z.object({
  body: z.string().trim().min(2, "Write a short note.").max(4000),
});

export const clientListQuerySchema = z.object({
  q: z.string().trim().max(120).optional().default(""),
  status: z.enum(["all", ...CLIENT_STATUSES]).optional().default("all"),
  page: z.coerce.number().int().min(1).optional().default(1),
});

export type ClientInput = z.infer<typeof clientInputSchema>;
export type ClientContactInput = z.infer<typeof clientContactSchema>;
