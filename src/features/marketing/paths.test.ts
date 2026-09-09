import { describe, expect, it } from "vitest";
import { marketingPaths, navItemIsActive, hrefForUseTemplate } from "@/features/marketing/paths";

describe("marketing paths", () => {
  it("keeps the public catalog off the workspace /templates route", () => {
    expect(marketingPaths.templates).toBe("/contract-templates");
    expect(marketingPaths.template("nda")).toBe("/contract-templates/nda");
    expect(marketingPaths.templates).not.toBe("/templates");
  });

  it("sends signed-out Use template to sign-up and signed-in users to the workspace library", () => {
    expect(hrefForUseTemplate(null)).toBe("/sign-up");
    expect(hrefForUseTemplate("/dashboard", "NDA")).toBe("/templates?tab=library&q=NDA");
  });

  it("marks nested catalog routes as Templates-active", () => {
    expect(navItemIsActive("/contract-templates", "/contract-templates/nda")).toBe(true);
    expect(navItemIsActive("/features", "/contract-templates")).toBe(false);
  });
});
