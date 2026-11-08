import { z } from "zod";
import { VARIABLE_SOURCES } from "@/features/templates/variables";
import { LIBRARY_KEYS } from "@/features/templates/library/types";

export const TEMPLATE_STATUSES = ["DRAFT", "PUBLISHED", "ARCHIVED"] as const;
export type TemplateStatus = (typeof TEMPLATE_STATUSES)[number];

export const PAGE_SIZE = 20;

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((value) => value || undefined);

export const templateInputSchema = z.object({
  name: z.string().trim().min(2, "Enter a template name.").max(120),
  description: optionalText(2000),
  category: optionalText(80),
  jurisdiction: optionalText(80),
  body: optionalText(40000),
});

export const templateVariableInputSchema = z.object({
  key: z
    .string()
    .trim()
    .min(2, "Enter a variable key.")
    .max(60)
    .regex(/^[a-zA-Z][a-zA-Z0-9_.-]*$/, "Use letters, numbers, dots, or dashes."),
  label: z.string().trim().min(2, "Enter a label.").max(80),
  source: z.enum(VARIABLE_SOURCES),
  path: optionalText(80),
  defaultValue: optionalText(200),
  required: z.boolean().optional(),
});

export const templateClauseInputSchema = z.object({
  key: z
    .string()
    .trim()
    .min(2, "Enter a clause key.")
    .max(60)
    .regex(/^[a-zA-Z][a-zA-Z0-9_.-]*$/, "Use letters, numbers, dots, or dashes."),
  title: z.string().trim().min(2, "Enter a clause title.").max(160),
  body: z.string().trim().min(2, "Enter the clause text.").max(8000),
  isRequired: z.boolean().optional(),
});

export const templateListQuerySchema = z.object({
  q: z.string().trim().max(120).optional().default(""),
  status: z.enum(["all", ...TEMPLATE_STATUSES]).optional().default("all"),
  page: z.coerce.number().int().min(1).optional().default(1),
});

export type TemplateInput = z.infer<typeof templateInputSchema>;
export type TemplateVariableInput = z.infer<typeof templateVariableInputSchema>;
export type TemplateClauseInput = z.infer<typeof templateClauseInputSchema>;

export const libraryInstallSchema = z.object({
  sourceKey: z.enum(LIBRARY_KEYS),
});

export type LibraryInstallInput = z.infer<typeof libraryInstallSchema>;

export const saveTemplateFromBuilderSchema = z.object({
  name: z.string().trim().min(2, "Enter a template name.").max(120),
  description: optionalText(2000),
});

export type SaveTemplateFromBuilderInput = z.infer<typeof saveTemplateFromBuilderSchema>;
