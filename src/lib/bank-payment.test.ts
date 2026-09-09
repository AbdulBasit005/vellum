import { describe, expect, it } from "vitest";
import {
  bankPaymentFromInput,
  bankPaymentLines,
  hasBankPayment,
} from "@/lib/bank-payment";

describe("bank payment helpers", () => {
  it("formats account details for invoice display", () => {
    const details = bankPaymentFromInput({
      bankAccountName: "Northwind Studio",
      bankName: "Harbor Bank",
      bankAccountNumber: "12345678",
      bankIban: "GB00HARB12345678123456",
      bankSwiftOrBic: "HARBGB2L",
    });
    expect(hasBankPayment(details)).toBe(true);
    expect(bankPaymentLines(details)).toEqual([
      "Account name: Northwind Studio",
      "Bank: Harbor Bank",
      "Account number: 12345678",
      "IBAN: GB00HARB12345678123456",
      "SWIFT / BIC: HARBGB2L",
    ]);
  });

  it("treats empty bank fields as absent", () => {
    expect(hasBankPayment(bankPaymentFromInput({}))).toBe(false);
    expect(bankPaymentLines(bankPaymentFromInput({}))).toEqual([]);
  });
});
