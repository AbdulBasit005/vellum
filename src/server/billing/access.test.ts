import { describe, expect, it } from "vitest";
import {
  applyRestrictedOverride,
  FREE_ENTITLEMENTS,
  entitlementAllows,
} from "@/server/billing/entitlements";

describe("entitlement restrictions", () => {
  it("free plan blocks issue/send/payments by default", () => {
    expect(entitlementAllows(FREE_ENTITLEMENTS["contracts.send"])).toBe(false);
    expect(entitlementAllows(FREE_ENTITLEMENTS["invoices.issue"])).toBe(false);
    expect(entitlementAllows(FREE_ENTITLEMENTS["payments.record"])).toBe(false);
    expect(entitlementAllows(FREE_ENTITLEMENTS["contracts.create"])).toBe(true);
  });

  it("restricted override strips paid writes but leaves numeric caps", () => {
    const restricted = applyRestrictedOverride({
      ...FREE_ENTITLEMENTS,
      "contracts.send": true,
      "payments.record": true,
      "clients.max": 25,
    });
    expect(restricted["contracts.send"]).toBe(false);
    expect(restricted["payments.record"]).toBe(false);
    expect(restricted["clients.max"]).toBe(25);
    expect(restricted["contracts.create"]).toBe(false);
  });
});
