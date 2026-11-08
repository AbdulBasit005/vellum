import { describe, expect, it } from "vitest";
import {
  LIBRARY_DISCLAIMER,
  LIBRARY_KEYS,
  getLibraryTemplate,
  listLibraryTemplates,
  searchLibraryTemplates,
  serializeServicesTable,
  parseServicesTable,
} from "@/features/templates/library";

describe("professional template catalog", () => {
  it("defines all 14 templates with disclaimer and signature markers", () => {
    const items = listLibraryTemplates();
    expect(items.map((item) => item.key).sort()).toEqual([...LIBRARY_KEYS].sort());
    for (const item of items) {
      expect(item.body).toContain(LIBRARY_DISCLAIMER);
      expect(item.body).toContain("[signature:Provider]");
      expect(item.body).toContain("[signature:Client]");
      expect(item.body).not.toContain("**");
      expect(item.body).not.toContain("{{provider.signerName}}");
      expect(item.body.toLowerCase()).not.toContain("honeybook");
      expect(item.clauses.length).toBeGreaterThan(5);
      expect(item.variables.some((variable) => variable.key === "services.table")).toBe(true);
    }
  });

  it("filters by category and search", () => {
    const marketing = searchLibraryTemplates("", "Marketing");
    expect(marketing.every((item) => item.category === "Marketing")).toBe(true);
    expect(searchLibraryTemplates("nda").some((item) => item.key === "nda")).toBe(true);
    expect(getLibraryTemplate("consulting").name).toMatch(/Consulting/);
  });

  it("keeps a UI disclaimer matching the catalog constant", () => {
    expect(LIBRARY_DISCLAIMER).toMatch(/not legal advice/i);
    expect(LIBRARY_DISCLAIMER).toMatch(/jurisdiction/i);
  });
});

describe("serializeServicesTable", () => {
  it("writes a markdown pipe table from structured rows", () => {
    const table = serializeServicesTable([
      { description: "Campaign", detail: "Q3 launch", quantity: "2", rate: "$1,000.00", total: "$2,000.00" },
    ]);
    expect(table).toContain("| Service | Description | Quantity | Rate | Total |");
    expect(table).toContain("| Campaign | Q3 launch | 2 | $1,000.00 | $2,000.00 |");
  });

  it("round-trips filled rows and ignores the empty placeholder", () => {
    const table = serializeServicesTable([
      { description: "POS license", detail: "Monthly", quantity: "1", rate: "25000", total: "25000" },
    ]);
    expect(parseServicesTable(table)).toEqual([
      { description: "POS license", detail: "Monthly", quantity: "1", rate: "25000", total: "25000" },
    ]);
    expect(parseServicesTable(serializeServicesTable([{ description: "", detail: "", quantity: "1", rate: "", total: "" }]))).toEqual([
      { description: "", detail: "", quantity: "1", rate: "", total: "" },
    ]);
  });
});
