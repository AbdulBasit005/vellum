import { describe, expect, it } from "vitest";
import { assertRecordableAmount, derivedPayableStatus, outstandingCents } from "@/features/payments/ledger";

describe("payment ledger arithmetic", () => {
  it("computes outstanding balance in integer cents", () => {
    expect(outstandingCents(55_800, 0)).toBe(55_800);
    expect(outstandingCents(55_800, 20_000)).toBe(35_800);
    expect(outstandingCents(55_800, 55_800)).toBe(0);
    expect(outstandingCents(100, 100)).toBe(0);
  });

  it("derives invoice payment status from the ledger", () => {
    expect(derivedPayableStatus(10_000, 0)).toBe("ISSUED");
    expect(derivedPayableStatus(10_000, 1)).toBe("PARTIALLY_PAID");
    expect(derivedPayableStatus(10_000, 9_999)).toBe("PARTIALLY_PAID");
    expect(derivedPayableStatus(10_000, 10_000)).toBe("PAID");
    expect(derivedPayableStatus(10_000, 12_000)).toBe("PAID");
  });

  it("rejects zero, negative, and overpayments", () => {
    expect(() => assertRecordableAmount(0, 1000)).toThrow(/greater than zero/);
    expect(() => assertRecordableAmount(-1, 1000)).toThrow(/greater than zero/);
    expect(() => assertRecordableAmount(1001, 1000)).toThrow(/outstanding balance/);
    expect(() => {
      assertRecordableAmount(1000, 1000);
    }).not.toThrow();
  });

  it("sums multiple payments without floats", () => {
    const total = 15_000;
    const payments = [5000, 3000, 7000];
    const paid = payments.reduce((sum, amount) => sum + amount, 0);
    expect(paid).toBe(15_000);
    expect(outstandingCents(total, paid)).toBe(0);
    expect(derivedPayableStatus(total, paid)).toBe("PAID");
  });
});
