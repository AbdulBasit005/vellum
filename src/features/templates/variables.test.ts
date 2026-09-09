import { describe, expect, it } from "vitest";
import { extractVariableKeys, replaceTemplateVariables, slugifyVariableKey } from "@/features/templates/variables";

const context = {
  client: {
    name: "Acme Co",
    company: "Acme Holdings",
    email: "legal@acme.test",
    phone: "555-0100",
    address: "1 Market Street\nSan Francisco, CA 94105",
  },
  company: {
    name: "Northwind",
    email: "hello@northwind.test",
    phone: "555-0200",
    website: "https://northwind.test",
    address: "10 Harbor Way\nBoston, MA 02110",
  },
  contract: {
    title: "Master services",
    value: "$1,500.00",
    startDate: "1 Sep 2026",
    endDate: "31 Aug 2027",
    paymentTerms: "Net 30",
  },
  custom: { retainer: "Yes" },
};

describe("replaceTemplateVariables", () => {
  it("replaces client, company, and contract tokens", () => {
    const rendered = replaceTemplateVariables(
      "This agreement is between {{company.name}} and {{client.name}} for {{contract.title}} ({{contract.value}}).",
      context,
    );
    expect(rendered).toBe(
      "This agreement is between Northwind and Acme Co for Master services ($1,500.00).",
    );
  });

  it("replaces company contact, client address, and custom variables", () => {
    const rendered = replaceTemplateVariables(
      "{{company.email}} | {{company.address}} | {{client.address}} | {{retainer}}",
      context,
    );
    expect(rendered).toContain("hello@northwind.test");
    expect(rendered).toContain("10 Harbor Way");
    expect(rendered).toContain("1 Market Street");
    expect(rendered).toContain("Yes");
  });

  it("replaces missing builtins with empty string and leaves underscore aliases", () => {
    const rendered = replaceTemplateVariables(
      "{{client.email}}|{{client_name}}|{{client_company}}|{{currency}}|{{provider_name}}",
      { ...context, client: { ...context.client, email: null } },
    );
    expect(rendered).toBe("|{{client_name}}|{{client_company}}|{{currency}}|{{provider_name}}");
  });

  it("trims spaces inside tokens", () => {
    expect(replaceTemplateVariables("{{ client.company }}", context)).toBe("Acme Holdings");
  });
});

describe("extractVariableKeys", () => {
  it("finds unique keys", () => {
    expect(extractVariableKeys("{{client.name}} and {{client.name}} plus {{company.name}}")).toEqual([
      "client.name",
      "company.name",
    ]);
  });
});

describe("slugifyVariableKey", () => {
  it("preserves mixed-case keys used in template bodies", () => {
    expect(slugifyVariableKey("noticePeriod")).toBe("noticePeriod");
  });
});
