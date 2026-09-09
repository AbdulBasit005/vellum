import { MAX_SAFE_CENTS } from "@/features/invoices/money";

export function outstandingCents(totalCents: number, paidCents: number) {
  if (!Number.isSafeInteger(totalCents) || !Number.isSafeInteger(paidCents)) {
    throw new RangeError("Amount is too large to calculate safely.");
  }
  if (totalCents < 0 || paidCents < 0) {
    throw new RangeError("Amount is invalid.");
  }
  return Math.max(0, totalCents - paidCents);
}

export function derivedPayableStatus(totalCents: number, paidCents: number) {
  if (paidCents <= 0) return "ISSUED" as const;
  if (paidCents >= totalCents) return "PAID" as const;
  return "PARTIALLY_PAID" as const;
}

export function assertRecordableAmount(amountCents: number, remainingCents: number) {
  if (!Number.isSafeInteger(amountCents) || amountCents <= 0) {
    throw new RangeError("Enter a payment greater than zero.");
  }
  if (amountCents > MAX_SAFE_CENTS) {
    throw new RangeError("Amount is too large.");
  }
  if (amountCents > remainingCents) {
    throw new RangeError("Payment cannot exceed the outstanding balance.");
  }
}
