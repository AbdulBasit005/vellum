import { z } from "zod";
import { extractVariableKeys, slugifyVariableKey } from "@/features/templates/variables";

export const SNAPSHOT_CLAUSE_SOURCES = ["body", "template", "custom"] as const;
export type SnapshotClauseSource = (typeof SNAPSHOT_CLAUSE_SOURCES)[number];

export type SnapshotClause = {
  id: string;
  source: SnapshotClauseSource;
  key: string;
  title: string;
  body: string;
  enabled: boolean;
};

export type ExtraParty = {
  id: string;
  role: string;
  name: string;
  company?: string;
  email?: string;
  phone?: string;
  address?: string;
};

export type ContractBuilderSnapshot = {
  version: 1;
  mode: "template" | "custom";
  preamble: string;
  clauses: SnapshotClause[];
  extraParties: ExtraParty[];
  customVariables: Record<string, string>;
};

const optionalTrimmed = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((value) => value || undefined);

export const snapshotClauseSchema = z.object({
  id: z.string().trim().min(1).max(80),
  source: z.enum(SNAPSHOT_CLAUSE_SOURCES),
  key: z.string().trim().min(1).max(80),
  title: z.string().max(160),
  body: z.string().max(8000),
  enabled: z.boolean(),
});

export const extraPartySchema = z.object({
  id: z.string().trim().min(1).max(80),
  role: z.string().trim().max(80),
  name: z.string().trim().max(160),
  company: optionalTrimmed(160),
  email: optionalTrimmed(254),
  phone: optionalTrimmed(40),
  address: optionalTrimmed(500),
});

function customVariableMap(value: unknown): Record<string, string> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const out: Record<string, string> = {};
  for (const [key, item] of Object.entries(value as Record<string, unknown>)) {
    if (!key.trim() || key.length > 80) continue;
    if (typeof item === "string") out[key] = item.slice(0, 8000);
  }
  return out;
}

export const contractBuilderSnapshotSchema = z.object({
  version: z.literal(1),
  mode: z.enum(["template", "custom"]),
  preamble: z.string().max(20000).optional().default(""),
  clauses: z.array(snapshotClauseSchema).max(200),
  extraParties: z.array(extraPartySchema).max(12).optional().default([]),
  customVariables: z.unknown().optional().transform(customVariableMap),
});

export type TemplateClauseSeed = {
  key: string;
  title: string;
  body: string;
  isRequired: boolean;
  sortOrder: number;
};

export function newBuilderId(prefix: string) {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export function splitMarkdownSections(source: string) {
  const normalized = source.replace(/\r\n/g, "\n").trim();
  if (!normalized) return { preamble: "", sections: [] as Array<{ title: string; body: string }> };

  const headingRe = /^##[ \t]+(.+)$/gm;
  const matches = [...normalized.matchAll(headingRe)];
  if (matches.length === 0) {
    return { preamble: normalized, sections: [] as Array<{ title: string; body: string }> };
  }

  const firstIndex = matches[0]?.index ?? 0;
  const preamble = normalized.slice(0, firstIndex).trim();
  const sections = matches.map((match, index) => {
    const title = match[1]?.trim() ?? "";
    const start = (match.index ?? 0) + match[0].length;
    const end = index + 1 < matches.length ? (matches[index + 1]?.index ?? normalized.length) : normalized.length;
    return { title, body: normalized.slice(start, end).trim() };
  });
  return { preamble, sections };
}

function titleKey(title: string) {
  return title.trim().toLowerCase().replace(/\s+/g, " ");
}

export function snapshotFromTemplate(input: {
  body: string;
  clauses: TemplateClauseSeed[];
}): ContractBuilderSnapshot {
  const { preamble, sections } = splitMarkdownSections(input.body);
  const clauses: SnapshotClause[] = [];
  const seenTitles = new Map<string, number>();

  for (const [index, section] of sections.entries()) {
    if (!section.title) continue;
    const slug = slugifyVariableKey(section.title) || `section-${index + 1}`;
    clauses.push({
      id: `body-${slug}-${index}`,
      source: "body",
      key: `body.${slug}`,
      title: section.title,
      body: section.body,
      enabled: true,
    });
    seenTitles.set(titleKey(section.title), clauses.length - 1);
  }

  const sorted = [...input.clauses].sort((left, right) => left.sortOrder - right.sortOrder);
  for (const clause of sorted) {
    const existingIndex = seenTitles.get(titleKey(clause.title));
    if (existingIndex != null) {
      const existing = clauses[existingIndex];
      if (!existing) continue;
      const extra = clause.body.trim();
      if (extra && !existing.body.includes(extra)) {
        existing.body = existing.body.trim() ? `${existing.body.trim()}\n\n${extra}` : extra;
      }
      continue;
    }
    clauses.push({
      id: `tpl-${clause.key}`,
      source: "template",
      key: clause.key,
      title: clause.title,
      body: clause.body,
      enabled: true,
    });
    seenTitles.set(titleKey(clause.title), clauses.length - 1);
  }

  return {
    version: 1,
    mode: "template",
    preamble,
    clauses,
    extraParties: [],
    customVariables: {},
  };
}

export const DEFAULT_PARTIES_BODY = [
  `This agreement (the "Agreement") is entered into as of {{contract.startDate}} (the "Effective Date") between the Provider and the Client named below.`,
  `Provider: {{company.name}}`,
  `{{company.address}}`,
  `{{company.email}} · {{company.phone}} · {{company.website}}`,
  `Client: {{client.company}}`,
  `{{client.name}}`,
  `{{client.address}}`,
  `{{client.email}} · {{client.phone}}`,
  `The Provider and the Client are each a "Party" and together the "Parties".`,
].join("\n");

export const DEFAULT_SIGNATURES_BODY = [
  "By signing, each signer confirms they are authorized to bind the party they represent.",
  "[signature:Provider]",
  "[signature:Client]",
].join("\n\n");

export const DEFAULT_SERVICES_BODY = [
  "Provider will perform the services listed below.",
  "{{services.table}}",
].join("\n\n");

export function emptyCustomSnapshot(): ContractBuilderSnapshot {
  return {
    version: 1,
    mode: "custom",
    preamble: "",
    clauses: [
      {
        id: "custom-parties",
        source: "custom",
        key: "parties",
        title: "Parties",
        body: DEFAULT_PARTIES_BODY,
        enabled: true,
      },
      {
        id: "custom-services",
        source: "custom",
        key: "services",
        title: "Services",
        body: DEFAULT_SERVICES_BODY,
        enabled: true,
      },
      {
        id: "custom-signatures",
        source: "custom",
        key: "signatures",
        title: "Signatures",
        body: DEFAULT_SIGNATURES_BODY,
        enabled: true,
      },
    ],
    extraParties: [],
    customVariables: {},
  };
}

export function parseBuilderSnapshot(raw: unknown): ContractBuilderSnapshot | null {
  const parsed = contractBuilderSnapshotSchema.safeParse(raw);
  if (!parsed.success) return null;
  return {
    version: 1,
    mode: parsed.data.mode,
    preamble: parsed.data.preamble,
    clauses: parsed.data.clauses,
    extraParties: parsed.data.extraParties,
    customVariables: parsed.data.customVariables,
  };
}

export function parseBuilderSnapshotJson(raw: string | null | undefined): ContractBuilderSnapshot | null {
  if (!raw?.trim()) return null;
  try {
    return parseBuilderSnapshot(JSON.parse(raw) as unknown);
  } catch {
    return null;
  }
}

export function formatExtraParties(parties: ExtraParty[]) {
  return parties
    .map((party) => {
      const name = party.name.trim();
      if (!name) return "";
      const lines = [
        `${party.role.trim() || "Party"}: ${name}`,
        party.company?.trim(),
        party.email?.trim(),
        party.phone?.trim(),
        party.address?.trim(),
      ].filter((line): line is string => Boolean(line));
      return lines.join("\n");
    })
    .filter(Boolean)
    .join("\n\n");
}

export function composeSnapshotBody(snapshot: ContractBuilderSnapshot) {
  const parts: string[] = [];
  if (snapshot.preamble.trim()) parts.push(snapshot.preamble.trim());

  const extraPartyText = formatExtraParties(snapshot.extraParties);
  let extraPartiesUsed = false;

  for (const clause of snapshot.clauses) {
    if (!clause.enabled) continue;
    const title = clause.title.trim();
    let text = clause.body.trim();
    if (!title || !text) continue;
    if (extraPartyText && /^parties$/i.test(title)) {
      text = `${text}\n\n${extraPartyText}`;
      extraPartiesUsed = true;
    }
    parts.push(`## ${title}\n${text}`);
  }

  if (extraPartyText && !extraPartiesUsed) {
    parts.unshift(`## Additional parties\n${extraPartyText}`);
  }

  return parts.join("\n\n");
}

export function moveSnapshotClause(clauses: SnapshotClause[], id: string, direction: -1 | 1) {
  const index = clauses.findIndex((clause) => clause.id === id);
  if (index < 0) return clauses;
  const nextIndex = index + direction;
  if (nextIndex < 0 || nextIndex >= clauses.length) return clauses;
  const next = [...clauses];
  const current = next[index];
  const swap = next[nextIndex];
  if (!current || !swap) return clauses;
  next[index] = swap;
  next[nextIndex] = current;
  return next;
}

export function duplicateSnapshotClause(clauses: SnapshotClause[], id: string) {
  const index = clauses.findIndex((clause) => clause.id === id);
  const source = clauses[index];
  if (!source) return clauses;
  const copy: SnapshotClause = {
    ...source,
    id: newBuilderId("copy"),
    source: "custom",
    key: `${source.key}-copy`,
    title: `${source.title.trim() || "Clause"} (copy)`,
    enabled: true,
  };
  const next = [...clauses];
  next.splice(index + 1, 0, copy);
  return next;
}

export function emptyCustomClause(): SnapshotClause {
  return {
    id: newBuilderId("custom"),
    source: "custom",
    key: `custom.${Date.now().toString(36)}`,
    title: "",
    body: "",
    enabled: true,
  };
}

export function emptyExtraParty(): ExtraParty {
  return {
    id: newBuilderId("party"),
    role: "",
    name: "",
  };
}

export type SnapshotValidation = {
  error?: string;
  fieldErrors: Record<string, string>;
};

export function validateSnapshotForGenerate(snapshot: ContractBuilderSnapshot): SnapshotValidation {
  const fieldErrors: Record<string, string> = {};
  const enabled = snapshot.clauses.filter((clause) => clause.enabled);

  if (enabled.length === 0) {
    return { error: "Enable at least one clause before generating the contract.", fieldErrors };
  }

  for (const [index, clause] of snapshot.clauses.entries()) {
    if (!clause.enabled) continue;
    if (clause.title.trim().length < 2) {
      fieldErrors[`clause-${index}-title`] = "Enter a clause title.";
    }
    if (clause.body.trim().length < 2) {
      fieldErrors[`clause-${index}-body`] = "Enter the clause text.";
    }
  }

  for (const [index, party] of snapshot.extraParties.entries()) {
    const hasAny = Boolean(
      party.role.trim() || party.name.trim() || party.company?.trim() || party.email?.trim(),
    );
    if (hasAny && !party.name.trim()) {
      fieldErrors[`party-${index}-name`] = "Enter a name for this party.";
    }
  }

  if (Object.keys(fieldErrors).length) {
    return { error: "Check the highlighted clauses before generating.", fieldErrors };
  }
  return { fieldErrors };
}

export function unresolvedVariableKeys(source: string) {
  return extractVariableKeys(source);
}

export function clausesForSavedTemplate(snapshot: ContractBuilderSnapshot) {
  return snapshot.clauses
    .filter((clause) => clause.enabled && clause.title.trim() && clause.body.trim())
    .map((clause, index) => {
      const base = slugifyVariableKey(clause.title) || slugifyVariableKey(clause.key) || `clause-${index + 1}`;
      return {
        key: `${base}-${index + 1}`.slice(0, 60),
        title: clause.title.trim(),
        body: clause.body.trim(),
        isRequired: false,
        sortOrder: index,
      };
    });
}
