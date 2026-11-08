import { formatDate, formatMoney } from "@/lib/format";
import {
  addressFromFields,
  extractVariableKeys,
  replaceTemplateVariables,
  type AddressFields,
  type ReplacementContext,
} from "@/features/templates/variables";
import type { ContractInput } from "@/features/contracts/schema";
import { composeSnapshotBody, type ContractBuilderSnapshot } from "@/features/contracts/builder";

type Clause = { key: string; title: string; body: string; isRequired: boolean; sortOrder: number };
type Variable = { key: string; source: string; defaultValue: string | null; required: boolean };
type CustomClause = { title: string; body: string };

export function composeTemplateBody(
  body: string,
  clauses: Clause[],
  selectedKeys: string[],
  customClauses: CustomClause[] = [],
) {
  const selected = clauses
    .filter((clause) => clause.isRequired || selectedKeys.includes(clause.key))
    .sort((left, right) => left.sortOrder - right.sortOrder);

  const parts = [
    body.trim(),
    ...selected.map((clause) => `## ${clause.title}\n${clause.body}`.trim()),
    ...customClauses
      .map((clause) => {
        const title = clause.title.trim();
        const text = clause.body.trim();
        if (!title || !text) return "";
        return `## ${title}\n${text}`;
      })
      .filter(Boolean),
  ].filter(Boolean);
  return parts.join("\n\n");
}

export function replacementContextFrom(input: {
  organizationName: string;
  organization?: (AddressFields & {
    contactEmail?: string | null;
    phone?: string | null;
    website?: string | null;
  }) | null;
  client: AddressFields & {
    name: string;
    company: string | null;
    email: string | null;
    phone: string | null;
  };
  data: ContractInput;
  custom?: Record<string, string>;
}): ReplacementContext {
  return {
    client: {
      name: input.client.name,
      company: input.client.company,
      email: input.client.email,
      phone: input.client.phone,
      address: addressFromFields(input.client),
    },
    company: {
      name: input.organizationName,
      email: input.organization?.contactEmail ?? "",
      phone: input.organization?.phone ?? "",
      website: input.organization?.website ?? "",
      address: addressFromFields(input.organization),
    },
    contract: {
      title: input.data.title,
      value: input.data.value != null ? formatMoney(input.data.value, input.data.currency ?? "USD") : "",
      startDate: input.data.startDate ? formatDate(input.data.startDate) : "",
      endDate: input.data.endDate ? formatDate(input.data.endDate) : "",
      paymentTerms: input.data.paymentTerms ?? "",
    },
    custom: input.custom ?? {},
  };
}

export function assertRequiredVariables(
  source: string,
  variables: Variable[],
  context: ReplacementContext,
) {
  const missing = variables
    .filter((variable) => variable.required)
    .filter((variable) => {
      if (variable.source === "CUSTOM") {
        const value = context.custom[variable.key] || variable.defaultValue;
        return !value;
      }
      return false;
    })
    .map((variable) => variable.key);

  return missing;
}

export function renderTemplateDocument(input: {
  body: string;
  clauses: Clause[];
  selectedKeys: string[];
  context: ReplacementContext;
  variables: Variable[];
  customClauses?: CustomClause[];
}) {
  const composed = composeTemplateBody(input.body, input.clauses, input.selectedKeys, input.customClauses);
  const withDefaults: ReplacementContext = {
    ...input.context,
    custom: {
      ...Object.fromEntries(
        input.variables
          .filter(
            (variable) =>
              variable.source === "CUSTOM" &&
              variable.defaultValue &&
              !variable.defaultValue.includes("{{"),
          )
          .map((variable) => [variable.key, variable.defaultValue ?? ""]),
      ),
      ...input.context.custom,
    },
  };
  return replaceTemplateVariables(composed, withDefaults);
}

function contextWithDefaults(input: {
  context: ReplacementContext;
  variables: Variable[];
}): ReplacementContext {
  return {
    ...input.context,
    custom: {
      ...Object.fromEntries(
        input.variables
          .filter(
            (variable) =>
              variable.source === "CUSTOM" &&
              variable.defaultValue &&
              !variable.defaultValue.includes("{{"),
          )
          .map((variable) => [variable.key, variable.defaultValue ?? ""]),
      ),
      ...input.context.custom,
    },
  };
}

export function renderSnapshotDocument(input: {
  snapshot: ContractBuilderSnapshot;
  context: ReplacementContext;
  variables: Variable[];
}) {
  const composed = composeSnapshotBody(input.snapshot);
  return replaceTemplateVariables(composed, contextWithDefaults(input));
}

export function requiredVariablesInSource(source: string, variables: Variable[]) {
  const used = new Set(extractVariableKeys(source));
  return variables.filter((variable) => variable.required && used.has(variable.key));
}

export function unresolvedTemplateTokens(source: string) {
  return extractVariableKeys(source);
}
