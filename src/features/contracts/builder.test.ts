import { describe, expect, it } from "vitest";
import {
  clausesForSavedTemplate,
  composeSnapshotBody,
  duplicateSnapshotClause,
  emptyCustomSnapshot,
  moveSnapshotClause,
  parseBuilderSnapshot,
  snapshotFromTemplate,
  splitMarkdownSections,
  validateSnapshotForGenerate,
} from "@/features/contracts/builder";

const templateBody = [
  "## Parties",
  "Provider: {{company.name}}",
  "## Services",
  "Provider will perform the services listed below.",
  "{{services.table}}",
  "## Governing law",
  "This Agreement is governed by the laws of {{jurisdiction}}.",
].join("\n\n");

const templateClauses = [
  {
    key: "services",
    title: "Services",
    body: "Work outside the description requires a written change.",
    isRequired: true,
    sortOrder: 0,
  },
  {
    key: "payment",
    title: "Payment terms",
    body: "Invoices are due according to {{contract.paymentTerms}}.",
    isRequired: true,
    sortOrder: 1,
  },
  {
    key: "renewal",
    title: "Renewal",
    body: "The agreement renews unless notice is given.",
    isRequired: false,
    sortOrder: 2,
  },
];

describe("splitMarkdownSections", () => {
  it("splits ## headings and keeps a preamble", () => {
    const split = splitMarkdownSections(`Preamble for {{client.name}}.\n\n## Scope\nWork is limited.`);
    expect(split.preamble).toContain("Preamble for {{client.name}}.");
    expect(split.sections).toEqual([{ title: "Scope", body: "Work is limited." }]);
  });
});

describe("snapshotFromTemplate", () => {
  it("makes every body section and unmatched template clause independently toggleable", () => {
    const snapshot = snapshotFromTemplate({ body: templateBody, clauses: templateClauses });
    const titles = snapshot.clauses.map((clause) => clause.title);
    expect(titles).toEqual(["Parties", "Services", "Governing law", "Payment terms", "Renewal"]);
    expect(snapshot.clauses.every((clause) => clause.enabled)).toBe(true);
    const services = snapshot.clauses.find((clause) => clause.title === "Services");
    expect(services?.body).toContain("{{services.table}}");
    expect(services?.body).toContain("Work outside the description requires a written change.");
  });
});

describe("composeSnapshotBody", () => {
  it("keeps the instance preamble and omits disabled clauses, following instance order", () => {
    const snapshot = snapshotFromTemplate({ body: templateBody, clauses: templateClauses });
    snapshot.preamble = "Introduction for this contract only.";
    const services = snapshot.clauses.find((clause) => clause.title === "Services");
    const payment = snapshot.clauses.find((clause) => clause.title === "Payment terms");
    if (services) services.enabled = false;
    if (payment) {
      snapshot.clauses = moveSnapshotClause(snapshot.clauses, payment.id, -1);
    }
    snapshot.clauses.push({
      id: "custom-1",
      source: "custom",
      key: "ownership",
      title: "No software ownership",
      body: "Payment of the subscription fee does not transfer ownership.",
      enabled: true,
    });

    const composed = composeSnapshotBody(snapshot);
    expect(composed.startsWith("Introduction for this contract only.")).toBe(true);
    expect(composed).toContain("## Parties");
    expect(composed).not.toContain("{{services.table}}");
    expect(composed).not.toContain("Work outside the description");
    expect(composed).toContain("## No software ownership");
    expect(composed.indexOf("Payment terms")).toBeLessThan(composed.indexOf("Governing law"));
  });

  it("appends extra parties to the Parties clause without writing them into other contracts", () => {
    const snapshot = emptyCustomSnapshot();
    snapshot.extraParties = [
      { id: "p1", role: "Guarantor", name: "Rahat Zone Holdings", email: "legal@rahat.test" },
    ];
    const composed = composeSnapshotBody(snapshot);
    expect(composed).toContain("Guarantor: Rahat Zone Holdings");
    expect(snapshot.clauses[0]?.body).not.toContain("Rahat Zone Holdings");
  });
});

describe("validateSnapshotForGenerate", () => {
  it("rejects enabled clauses with empty titles or bodies", () => {
    const snapshot = emptyCustomSnapshot();
    snapshot.clauses.push({
      id: "empty",
      source: "custom",
      key: "empty",
      title: " ",
      body: "",
      enabled: true,
    });
    const result = validateSnapshotForGenerate(snapshot);
    expect(result.error).toBeTruthy();
    expect(Object.keys(result.fieldErrors).length).toBeGreaterThan(0);
  });

  it("allows disabled empty custom clauses", () => {
    const snapshot = emptyCustomSnapshot();
    snapshot.clauses.push({
      id: "empty",
      source: "custom",
      key: "empty",
      title: "",
      body: "",
      enabled: false,
    });
    expect(validateSnapshotForGenerate(snapshot).error).toBeUndefined();
  });
});

describe("parseBuilderSnapshot", () => {
  it("round-trips a stored snapshot and rejects unknown versions", () => {
    const snapshot = emptyCustomSnapshot();
    expect(parseBuilderSnapshot(snapshot)?.mode).toBe("custom");
    expect(parseBuilderSnapshot({ ...snapshot, version: 2 })).toBeNull();
  });
});

describe("emptyCustomSnapshot", () => {
  it("starts with parties, a services table token, and signatures", () => {
    const snapshot = emptyCustomSnapshot();
    expect(snapshot.clauses.map((clause) => clause.title)).toEqual(["Parties", "Services", "Signatures"]);
    expect(snapshot.clauses.find((clause) => clause.title === "Services")?.body).toContain("{{services.table}}");
  });
});

describe("duplicate and template export", () => {
  it("duplicates as a custom clause and exports only enabled clauses", () => {
    const snapshot = emptyCustomSnapshot();
    snapshot.clauses = duplicateSnapshotClause(snapshot.clauses, snapshot.clauses[0]!.id);
    expect(snapshot.clauses).toHaveLength(4);
    expect(snapshot.clauses[1]?.source).toBe("custom");
    snapshot.clauses[0]!.enabled = false;
    const exported = clausesForSavedTemplate(snapshot);
    expect(exported.some((clause) => clause.title === "Parties")).toBe(false);
    expect(exported.some((clause) => clause.title === "Signatures")).toBe(true);
  });
});
