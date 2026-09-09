import { describe, expect, it } from "vitest";
import { documentModelFromSnapshot, documentPlainText } from "@/features/documents/snapshot";

const generatedAt = new Date("2026-03-01T00:00:00.000Z");

function snapshot(
  overrides: Partial<Parameters<typeof documentModelFromSnapshot>[0]> = {},
): Parameters<typeof documentModelFromSnapshot>[0] {
  return {
    contractId: "c_test",
    version: 1,
    title: "Master Services Agreement",
    description: null,
    body: "Payment is due within 30 days.",
    valueCents: 150000,
    currency: "USD",
    startDate: new Date("2026-01-15T00:00:00.000Z"),
    endDate: null,
    paymentTerms: null,
    clientName: "Client Alpha",
    clientCompany: "Alpha LLC",
    organizationName: "Northwind",
    templateVersion: 1,
    generatedAt,
    isImmutable: false,
    ...overrides,
  };
}

describe("documentModelFromSnapshot", () => {
  it("omits empty optional fields from particulars", () => {
    const model = documentModelFromSnapshot(snapshot());
    const labels = model.particulars.map((item) => item.label);
    expect(labels).toContain("Value");
    expect(labels).toContain("Start date");
    expect(labels).toContain("Template version");
    expect(labels).not.toContain("End date");
    expect(labels).not.toContain("Payment terms");
    expect(model.particulars.find((item) => item.label === "Value")?.value).toContain("1,500.00");
  });

  it("serializes snapshot body rather than live template text", () => {
    const model = documentModelFromSnapshot(
      snapshot({ body: "Payment is due within 30 days.\n\nLong Address\n1234 Extremely Long Boulevard" }),
    );
    const text = documentPlainText(model);
    expect(text).toContain("Payment is due within 30 days.");
    expect(text).toContain("1234 Extremely Long Boulevard");
    expect(text).not.toContain("15 days");
  });
});
