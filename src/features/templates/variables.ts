import { formatPostalAddress } from "@/lib/address";

export const VARIABLE_SOURCES = ["CLIENT", "COMPANY", "CONTRACT", "CUSTOM"] as const;
export type VariableSource = (typeof VARIABLE_SOURCES)[number];

export type BuiltinVariable = {
  key: string;
  label: string;
  source: Exclude<VariableSource, "CUSTOM">;
  path: string;
};

export const BUILTIN_VARIABLES: readonly BuiltinVariable[] = [
  { key: "client.name", label: "Client name", source: "CLIENT", path: "name" },
  { key: "client.company", label: "Client company", source: "CLIENT", path: "company" },
  { key: "client.email", label: "Client email", source: "CLIENT", path: "email" },
  { key: "client.phone", label: "Client phone", source: "CLIENT", path: "phone" },
  { key: "client.address", label: "Client address", source: "CLIENT", path: "address" },
  { key: "company.name", label: "Organization name", source: "COMPANY", path: "name" },
  { key: "company.email", label: "Organization email", source: "COMPANY", path: "email" },
  { key: "company.phone", label: "Organization phone", source: "COMPANY", path: "phone" },
  { key: "company.website", label: "Organization website", source: "COMPANY", path: "website" },
  { key: "company.address", label: "Organization address", source: "COMPANY", path: "address" },
  { key: "contract.title", label: "Contract title", source: "CONTRACT", path: "title" },
  { key: "contract.value", label: "Contract value", source: "CONTRACT", path: "value" },
  { key: "contract.startDate", label: "Start date", source: "CONTRACT", path: "startDate" },
  { key: "contract.endDate", label: "End date", source: "CONTRACT", path: "endDate" },
  { key: "contract.paymentTerms", label: "Payment terms", source: "CONTRACT", path: "paymentTerms" },
] as const;

export type ReplacementContext = {
  client: {
    name: string;
    company: string | null;
    email: string | null;
    phone: string | null;
    address: string;
  };
  company: {
    name: string;
    email: string;
    phone: string;
    website: string;
    address: string;
  };
  contract: {
    title: string;
    value: string;
    startDate: string;
    endDate: string;
    paymentTerms: string;
  };
  custom: Record<string, string>;
};

const TOKEN = /\{\{\s*([a-zA-Z0-9_.-]+)\s*\}\}/g;

export function replaceTemplateVariables(source: string, context: ReplacementContext) {
  return source.replace(TOKEN, (full, key: string) => {
    const builtin = BUILTIN_VARIABLES.find((item) => item.key === key);
    if (builtin) {
      const value = valueForBuiltin(builtin, context);
      return value || "";
    }
    if (key in context.custom) {
      return context.custom[key] ?? "";
    }
    return full;
  });
}

function valueForBuiltin(variable: BuiltinVariable, context: ReplacementContext) {
  if (variable.source === "CLIENT") {
    const value = context.client[variable.path as keyof ReplacementContext["client"]];
    return value ?? "";
  }
  if (variable.source === "COMPANY") {
    const value = context.company[variable.path as keyof ReplacementContext["company"]];
    return value ?? "";
  }
  return context.contract[variable.path as keyof ReplacementContext["contract"]] ?? "";
}

export function extractVariableKeys(source: string) {
  const keys = new Set<string>();
  for (const match of source.matchAll(TOKEN)) {
    if (match[1]) keys.add(match[1]);
  }
  return [...keys];
}

export function slugifyVariableKey(raw: string) {
  return raw
    .trim()
    .replace(/[^a-zA-Z0-9_.-]+/g, ".")
    .replace(/^\.+|\.+$/g, "")
    .slice(0, 60);
}

export type AddressFields = {
  addressLine1?: string | null;
  addressLine2?: string | null;
  city?: string | null;
  region?: string | null;
  postalCode?: string | null;
  country?: string | null;
};

export function addressFromFields(input: AddressFields | null | undefined) {
  if (!input) return "";
  return formatPostalAddress(input);
}
