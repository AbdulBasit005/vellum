import { describe, expect, it } from "vitest";
import { hasPermission, isRole } from "@/lib/permissions";

describe("permissions", () => {
  it("treats owner as fully privileged", () => {
    expect(hasPermission("OWNER", "org:manage")).toBe(true);
    expect(hasPermission("OWNER", "contracts:write")).toBe(true);
  });

  it("prevents viewers from writing contracts", () => {
    expect(hasPermission("VIEWER", "contracts:read")).toBe(true);
    expect(hasPermission("VIEWER", "contracts:write")).toBe(false);
    expect(hasPermission("VIEWER", "audit:read")).toBe(true);
    expect(hasPermission("MEMBER", "audit:read")).toBe(false);
    expect(hasPermission("OWNER", "audit:read")).toBe(true);
  });

  it("rejects unknown roles", () => {
    expect(isRole("OWNER")).toBe(true);
    expect(isRole("SUPERADMIN")).toBe(false);
  });
});
