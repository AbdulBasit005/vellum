import { describe, expect, it } from "vitest";
import { composeTemplateBody, renderSnapshotDocument, renderTemplateDocument } from "@/features/templates/render";

const clauses = [
  { key: "scope", title: "Scope", body: "Work is limited to {{contract.title}}.", isRequired: true, sortOrder: 0 },
  { key: "retainer", title: "Retainer", body: "Retainer: {{retainer}}.", isRequired: false, sortOrder: 1 },
];

describe("composeTemplateBody", () => {
  it("always includes required clauses and selected optional ones", () => {
    const composed = composeTemplateBody("Preamble for {{client.name}}.", clauses, ["retainer"]);
    expect(composed).toContain("Preamble for {{client.name}}.");
    expect(composed).toContain("Scope");
    expect(composed).toContain("Retainer");
  });

  it("omits optional clauses that were not selected", () => {
    const composed = composeTemplateBody("Preamble.", clauses, []);
    expect(composed).toContain("## Scope");
    expect(composed).not.toContain("Retainer");
  });

  it("appends snapshot-only custom clauses", () => {
    const composed = composeTemplateBody("Preamble.", clauses, [], [
      { title: "Rush work", body: "Rush fees apply." },
    ]);
    expect(composed).toContain("## Rush work");
    expect(composed).toContain("Rush fees apply.");
  });
});

describe("renderTemplateDocument", () => {
  it("replaces tokens after composing clauses", () => {
    const rendered = renderTemplateDocument({
      body: "Between {{company.name}} and {{client.name}}.",
      clauses,
      selectedKeys: ["retainer"],
      variables: [{ key: "retainer", source: "CUSTOM", defaultValue: "Yes", required: true }],
      context: {
        client: { name: "Acme", company: null, email: null, phone: null, address: "" },
        company: { name: "Northwind", email: "", phone: "", website: "", address: "" },
        contract: {
          title: "MSA",
          value: "",
          startDate: "",
          endDate: "",
          paymentTerms: "",
        },
        custom: {},
      },
    });
    expect(rendered).toContain("Between Northwind and Acme.");
    expect(rendered).toContain("Work is limited to MSA.");
    expect(rendered).toContain("Retainer: Yes.");
  });

  it("does not freeze nested template tokens from custom defaults", () => {
    const rendered = renderTemplateDocument({
      body: "Signer: {{provider.signerName}}.",
      clauses: [],
      selectedKeys: [],
      variables: [{ key: "provider.signerName", source: "CUSTOM", defaultValue: "{{company.name}}", required: false }],
      context: {
        client: { name: "Acme", company: null, email: null, phone: null, address: "" },
        company: { name: "Northwind", email: "", phone: "", website: "", address: "" },
        contract: {
          title: "MSA",
          value: "",
          startDate: "",
          endDate: "",
          paymentTerms: "",
        },
        custom: { "provider.signerName": "" },
      },
    });
    expect(rendered).toBe("Signer: .");
    expect(rendered).not.toContain("{{company.name}}");
  });

  it("renders only enabled snapshot clauses in instance order", () => {
    const rendered = renderSnapshotDocument({
      snapshot: {
        version: 1,
        mode: "template",
        preamble: "",
        extraParties: [],
        customVariables: {},
        clauses: [
          {
            id: "a",
            source: "template",
            key: "fees",
            title: "Fees",
            body: "Fee: {{contract.value}}.",
            enabled: true,
          },
          {
            id: "b",
            source: "template",
            key: "services",
            title: "Services",
            body: "Development services.",
            enabled: false,
          },
          {
            id: "c",
            source: "custom",
            key: "ownership",
            title: "No software ownership",
            body: "Subscription does not transfer ownership.",
            enabled: true,
          },
        ],
      },
      variables: [],
      context: {
        client: { name: "Acme", company: null, email: null, phone: null, address: "" },
        company: { name: "Northwind", email: "", phone: "", website: "", address: "" },
        contract: {
          title: "POS rental",
          value: "$2,000.00",
          startDate: "",
          endDate: "",
          paymentTerms: "",
        },
        custom: {},
      },
    });
    expect(rendered).toContain("Fee: $2,000.00.");
    expect(rendered).toContain("No software ownership");
    expect(rendered).not.toContain("Development services.");
  });
});
