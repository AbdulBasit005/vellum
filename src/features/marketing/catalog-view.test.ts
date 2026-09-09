import { describe, expect, it } from "vitest";
import { catalogHeadings, catalogPurpose } from "@/features/marketing/catalog-view";
import { LIBRARY_KEYS, getLibraryTemplate, listLibraryTemplates } from "@/features/templates/library";

describe("public catalog view helpers", () => {
  it("reads headings and purpose from catalog bodies only", () => {
    const template = getLibraryTemplate("marketing-services");
    expect(catalogHeadings(template)).toContain("Parties");
    expect(catalogHeadings(template)).toContain("Signatures");
    expect(catalogPurpose(template)).toMatch(/marketing services/i);
    expect(catalogPurpose(template)).not.toMatch(/organizationId|tokenHash/i);
  });

  it("covers every public catalog key", () => {
    const keys = listLibraryTemplates().map((item) => item.key);
    expect(keys.sort()).toEqual([...LIBRARY_KEYS].sort());
  });
});
