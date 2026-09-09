import { describe, expect, it } from "vitest";
import { centsToInput, parseMoneyToCents } from "@/features/contracts/money";
import { contractInputSchema } from "@/features/contracts/schema";

describe("parseMoneyToCents", () => {
  it("parses whole and fractional amounts", () => {
    expect(parseMoneyToCents("12")).toBe(1200);
    expect(parseMoneyToCents("12.5")).toBe(1250);
    expect(parseMoneyToCents("1,200.00")).toBe(120000);
  });

  it("rejects invalid amounts", () => {
    expect(parseMoneyToCents("12.345")).toBeNull();
    expect(parseMoneyToCents("-1")).toBeNull();
    expect(parseMoneyToCents("abc")).toBeNull();
  });

  it("round-trips through the input helper", () => {
    expect(centsToInput(1250)).toBe("12.50");
  });
});

describe("contractInputSchema", () => {
  const base = { clientId: "client_1", title: "Master services" };

  it("requires a title and client", () => {
    expect(contractInputSchema.safeParse({ title: "A" }).success).toBe(false);
    expect(contractInputSchema.safeParse({ clientId: "x", title: "A" }).success).toBe(false);
  });

  it("rejects an end date before the start date", () => {
    const result = contractInputSchema.safeParse({
      ...base,
      startDate: "2026-08-10",
      endDate: "2026-08-01",
    });
    expect(result.success).toBe(false);
  });

  it("accepts empty optional commercial fields", () => {
    const result = contractInputSchema.safeParse({
      ...base,
      description: "",
      value: "",
      paymentTerms: "",
    });
    expect(result.success).toBe(true);
  });
});
