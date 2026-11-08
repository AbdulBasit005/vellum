import { describe, expect, it } from "vitest";
import { calculateQuotationTotals, packageLineCents } from "@/features/quotations/money";

describe("quotation money", () => {
  it("multiplies package quantity by unit price", () => {
    expect(packageLineCents(10, 2500)).toBe(25_000);
  });

  it("sums packages and adds service charge", () => {
    const totals = calculateQuotationTotals({
      packages: [
        {
          title: "Display",
          quantity: 2,
          unitLabel: "ads",
          unitPriceCents: 10_000,
        },
        {
          title: "Search",
          quantity: 3,
          unitLabel: "ads",
          unitPriceCents: 5_000,
        },
      ],
      serviceChargeCents: 1_500,
    });

    expect(totals.subtotalCents).toBe(35_000);
    expect(totals.serviceChargeCents).toBe(1_500);
    expect(totals.totalCents).toBe(36_500);
    expect(totals.packages[0]?.lineCents).toBe(20_000);
    expect(totals.packages[1]?.lineCents).toBe(15_000);
  });
});
