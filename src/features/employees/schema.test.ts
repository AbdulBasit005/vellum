import { describe, expect, it } from "vitest";
import { employeeInputSchema, salarySlipInputSchema, salarySlipTotals } from "@/features/employees/schema";

describe("employee schema", () => {
  it("accepts a minimal employee", () => {
    const parsed = employeeInputSchema.safeParse({ name: "Alex Rivera" });
    expect(parsed.success).toBe(true);
  });

  it("rejects short names", () => {
    const parsed = employeeInputSchema.safeParse({ name: "A" });
    expect(parsed.success).toBe(false);
  });
});

describe("salary slip schema", () => {
  it("computes gross and net", () => {
    expect(
      salarySlipTotals({
        basicCents: 500_000,
        allowancesCents: 50_000,
        deductionsCents: 75_000,
      }),
    ).toEqual({
      allowancesCents: 50_000,
      deductionsCents: 75_000,
      grossCents: 550_000,
      netCents: 475_000,
    });
  });

  it("rolls commission lines into allowances and gross", () => {
    expect(
      salarySlipTotals({
        basicCents: 0,
        allowancesCents: 0,
        deductionsCents: 0,
        lines: [{ label: "Sales commission", kind: "commission", amountCents: 120_000 }],
      }),
    ).toEqual({
      allowancesCents: 120_000,
      deductionsCents: 0,
      grossCents: 120_000,
      netCents: 120_000,
    });
  });

  it("rejects period end before start", () => {
    const parsed = salarySlipInputSchema.safeParse({
      periodStart: "2026-02-01",
      periodEnd: "2026-01-01",
      basicCents: "1000.00",
    });
    expect(parsed.success).toBe(false);
  });

  it("rejects deductions above gross", () => {
    const parsed = salarySlipInputSchema.safeParse({
      periodStart: "2026-01-01",
      periodEnd: "2026-01-31",
      basicCents: "100.00",
      deductionsCents: "200.00",
    });
    expect(parsed.success).toBe(false);
  });

  it("parses money fields", () => {
    const parsed = salarySlipInputSchema.safeParse({
      periodStart: "2026-01-01",
      periodEnd: "2026-01-31",
      basicCents: "2500.00",
      allowancesCents: "100.50",
      deductionsCents: "50.25",
      currency: "USD",
    });
    expect(parsed.success).toBe(true);
    if (!parsed.success) return;
    expect(parsed.data.basicCents).toBe(250_000);
    expect(parsed.data.allowancesCents).toBe(10_050);
    expect(parsed.data.deductionsCents).toBe(5_025);
  });
});
