import { z } from "zod";
import { parseMoneyToCents } from "@/features/contracts/money";
import { ORG_CURRENCIES } from "@/features/organization/schema";

export const CONTRACT_STATUSES = ["DRAFT", "ACTIVE", "COMPLETED", "CANCELLED"] as const;
export type ContractStatus = (typeof CONTRACT_STATUSES)[number];

export const CONTRACT_CURRENCIES = ORG_CURRENCIES;
export type ContractCurrency = (typeof CONTRACT_CURRENCIES)[number];

export const CONTRACT_SORTS = ["updated", "title", "value", "start"] as const;
export type ContractSort = (typeof CONTRACT_SORTS)[number];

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
    const cents = parseMoneyToCents(value);
    if (cents == null) {
      ctx.addIssue({ code: "custom", message: "Enter a valid amount." });
      return z.NEVER;
    }
    return cents;
  });

export const contractInputSchema = z
  .object({
    clientId: z.string().trim().min(1, "Select a client."),
    title: z.string().trim().min(2, "Enter a contract title.").max(160),
    description: optionalText(2000),
    value: optionalMoney,
    currency: z.enum(CONTRACT_CURRENCIES).optional(),
    startDate: optionalDate,
    endDate: optionalDate,
    paymentTerms: optionalText(500),
    body: optionalText(20000),
  })
  .refine(
    (data) => !data.startDate || !data.endDate || data.endDate.getTime() >= data.startDate.getTime(),
    { message: "End date must be on or after the start date.", path: ["endDate"] },
  );

export const contractListQuerySchema = z.object({
  q: z.string().trim().max(120).optional().default(""),
  status: z.enum(["all", ...CONTRACT_STATUSES]).optional().default("all"),
  sort: z.enum(CONTRACT_SORTS).optional().default("updated"),
  dir: z.enum(["asc", "desc"]).optional().default("desc"),
  page: z.coerce.number().int().min(1).optional().default(1),
  clientId: z.string().trim().optional(),
});

export type ContractInput = z.infer<typeof contractInputSchema>;
export type ContractListQuery = z.infer<typeof contractListQuerySchema>;

export const customClauseInputSchema = z.object({
  title: z.string().trim().min(2, "Enter a clause title.").max(160),
  body: z.string().trim().min(2, "Enter the clause text.").max(8000),
});

export const customClausesInputSchema = z.array(customClauseInputSchema).max(20);

export {
  contractBuilderSnapshotSchema,
  extraPartySchema,
  snapshotClauseSchema,
} from "@/features/contracts/builder";
