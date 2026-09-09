import { describe, expect, it } from "vitest";
import { forOrganization, ownedByOrganization } from "@/server/tenant";

describe("tenant isolation helpers", () => {
  it("scopes queries by organization id from session, not the client", () => {
    expect(forOrganization("org_a")).toEqual({ organizationId: "org_a" });
  });

  it("hides records that belong to another organization", () => {
    const foreign = { id: "c1", organizationId: "org_b" };
    expect(ownedByOrganization(foreign, "org_a")).toBeNull();
    expect(ownedByOrganization(foreign, "org_b")).toEqual(foreign);
  });
});
