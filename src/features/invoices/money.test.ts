import { describe, expect, it } from "vitest";
import {
  bpsToPercentInput,
  calculateInvoiceTotals,
  divRound,
  lineAmountCents,
  MAX_SAFE_CENTS,
  milliToInput,
  parsePercentToBps,
  parseQuantityToMilli,
} from "@/features/invoices/money";

describe("quantity and tax parsing", () => {
  it("parses quantities up to three decimal places", () => {
    expect(parseQuantityToMilli("1")).toBe(1000);
    expect(parseQuantityToMilli("1.5")).toBe(1500);
    expect(parseQuantityToMilli("0.001")).toBe(1);
    expect(parseQuantityToMilli("1,000.25")).toBe(1_000_250);
    expect(parseQuantityToMilli("1.2345")).toBeNull();
    expect(parseQuantityToMilli("-1")).toBeNull();
  });

  it("round-trips quantity input", () => {
    expect(milliToInput(1000)).toBe("1");
    expect(milliToInput(1500)).toBe("1.5");
    expect(milliToInput(1)).toBe("0.001");
  });

  it("parses tax percents as basis points", () => {
    expect(parsePercentToBps("")).toBe(0);
    expect(parsePercentToBps("20")).toBe(2000);
    expect(parsePercentToBps("20.5")).toBe(2050);
    expect(parsePercentToBps("100")).toBe(10_000);
    expect(parsePercentToBps("100.01")).toBeNull();
    expect(bpsToPercentInput(2050)).toBe("20.5");
  });
});

describe("integer invoice arithmetic", () => {
  it("rounds line amounts half-up in cents", () => {
    expect(lineAmountCents(1000, 1250)).toBe(1250);
    expect(lineAmountCents(1500, 1)).toBe(2);
    expect(lineAmountCents(333, 100)).toBe(33);
    expect(lineAmountCents(0, 9999)).toBe(0);
    expect(lineAmountCents(2000, 0)).toBe(0);
  });

  it("uses half-up division", () => {
    expect(divRound(5, 2)).toBe(3);
    expect(divRound(4, 2)).toBe(2);
    expect(divRound(1, 3)).toBe(0);
  });

  it("sums multiple line items", () => {
    const totals = calculateInvoiceTotals({
      lines: [
        { description: "Design", quantityMilli: 1000, unitPriceCents: 10_000 },
        { description: "Hours", quantityMilli: 2500, unitPriceCents: 15_000 },
      ],
    });
    expect(totals.subtotalCents).toBe(47_500);
    expect(totals.discountCents).toBe(0);
    expect(totals.taxCents).toBe(0);
    expect(totals.totalCents).toBe(47_500);
  });

  it("applies invoice-level discount then tax", () => {
    const totals = calculateInvoiceTotals({
      lines: [{ description: "Retainer", quantityMilli: 1000, unitPriceCents: 10_000 }],
      discountCents: 1000,
      taxBps: 2000,
    });
    expect(totals.subtotalCents).toBe(10_000);
    expect(totals.discountCents).toBe(1000);
    expect(totals.taxCents).toBe(1800);
    expect(totals.totalCents).toBe(10_800);
  });

  it("clamps discount to the subtotal", () => {
    const totals = calculateInvoiceTotals({
      lines: [{ description: "Item", quantityMilli: 1000, unitPriceCents: 500 }],
      discountCents: 9999,
    });
    expect(totals.discountCents).toBe(500);
    expect(totals.totalCents).toBe(0);
  });

  it("keeps zero-value lines", () => {
    const totals = calculateInvoiceTotals({
      lines: [
        { description: "Complimentary", quantityMilli: 1000, unitPriceCents: 0 },
        { description: "Billable", quantityMilli: 1000, unitPriceCents: 2500 },
      ],
      taxBps: 500,
    });
    expect(totals.lines[0].lineCents).toBe(0);
    expect(totals.subtotalCents).toBe(2500);
    expect(totals.taxCents).toBe(125);
    expect(totals.totalCents).toBe(2625);
  });

  it("calculates 20.5% tax without floats", () => {
    const totals = calculateInvoiceTotals({
      lines: [{ description: "Service", quantityMilli: 1000, unitPriceCents: 9999 }],
      taxBps: 2050,
    });
    expect(totals.taxCents).toBe(2050);
    expect(totals.totalCents).toBe(12_049);
  });

  it("handles large safe amounts", () => {
    const totals = calculateInvoiceTotals({
      lines: [{ description: "Enterprise", quantityMilli: 100_000, unitPriceCents: 2_500_000 }],
    });
    expect(totals.totalCents).toBe(250_000_000);
  });

  it("rounds tax half-up on awkward cents", () => {
    const totals = calculateInvoiceTotals({
      lines: [{ description: "Item", quantityMilli: 1000, unitPriceCents: 333 }],
      taxBps: 1000,
    });
    expect(totals.taxCents).toBe(33);
    expect(totals.totalCents).toBe(366);
  });

  it("applies quantity, discount, and tax together", () => {
    const totals = calculateInvoiceTotals({
      lines: [
        { description: "Design", quantityMilli: 1000, unitPriceCents: 10_000 },
        { description: "Hours", quantityMilli: 2500, unitPriceCents: 15_000 },
      ],
      discountCents: 1000,
      taxBps: 2000,
    });
    expect(totals.subtotalCents).toBe(47_500);
    expect(totals.discountCents).toBe(1000);
    expect(totals.taxCents).toBe(9300);
    expect(totals.totalCents).toBe(55_800);
  });

  it("rejects amounts that overflow safe integer cents", () => {
    expect(() => lineAmountCents(1_000_000_000, MAX_SAFE_CENTS)).toThrow(RangeError);
  });
});
