import { parseMoneyToCents } from "@/features/contracts/money";

export const MAX_SAFE_CENTS = 99_999_999_99;

export function parseQuantityToMilli(raw: string): number | null {
  const trimmed = raw.trim().replace(/,/g, "");
  if (!trimmed) return null;
  if (!/^\d+(\.\d{1,3})?$/.test(trimmed)) return null;
  const [whole, fraction = ""] = trimmed.split(".");
  const milli = Number.parseInt(whole, 10) * 1000 + Number.parseInt(fraction.padEnd(3, "0") || "0", 10);
  if (!Number.isSafeInteger(milli) || milli < 0 || milli > 1_000_000_000) return null;
  return milli;
}

export function milliToInput(milli: number) {
  const whole = Math.trunc(milli / 1000);
  const frac = milli % 1000;
  if (frac === 0) return String(whole);
  return `${whole}.${String(frac).padStart(3, "0").replace(/0+$/, "")}`;
}

export function parsePercentToBps(raw: string): number | null {
  const trimmed = raw.trim().replace(/%/g, "");
  if (!trimmed) return 0;
  if (!/^\d+(\.\d{1,2})?$/.test(trimmed)) return null;
  const [whole, fraction = ""] = trimmed.split(".");
  const bps = Number.parseInt(whole, 10) * 100 + Number.parseInt(fraction.padEnd(2, "0") || "0", 10);
  if (!Number.isSafeInteger(bps) || bps < 0 || bps > 10_000) return null;
  return bps;
}

export function bpsToPercentInput(bps: number) {
  const whole = Math.trunc(bps / 100);
  const frac = bps % 100;
  if (frac === 0) return String(whole);
  return `${whole}.${String(frac).padStart(2, "0").replace(/0+$/, "")}`;
}

export function parseMoneyCents(raw: string): number | null {
  const cents = parseMoneyToCents(raw);
  if (cents == null || cents > MAX_SAFE_CENTS) return null;
  return cents;
}

/** Half-up division for non-negative integers. */
export function divRound(numerator: number, denominator: number) {
  if (!Number.isSafeInteger(numerator) || !Number.isSafeInteger(denominator)) {
    throw new RangeError("Amount is too large to calculate safely.");
  }
  if (numerator < 0 || denominator <= 0) {
    throw new RangeError("Amount is invalid.");
  }
  return Math.trunc((numerator + Math.trunc(denominator / 2)) / denominator);
}

export function lineAmountCents(quantityMilli: number, unitPriceCents: number) {
  if (quantityMilli === 0 || unitPriceCents === 0) return 0;
  if (unitPriceCents > 0 && quantityMilli > Number.MAX_SAFE_INTEGER / unitPriceCents) {
    throw new RangeError("Line amount is too large.");
  }
  const product = quantityMilli * unitPriceCents;
  const cents = divRound(product, 1000);
  if (cents > MAX_SAFE_CENTS) {
    throw new RangeError("Line amount is too large.");
  }
  return cents;
}

export type InvoiceLineInput = {
  description: string;
  quantityMilli: number;
  unitPriceCents: number;
};

export type InvoiceTotals = {
  lines: Array<InvoiceLineInput & { lineCents: number }>;
  subtotalCents: number;
  discountCents: number;
  taxBps: number;
  taxCents: number;
  totalCents: number;
};

export function calculateInvoiceTotals(input: {
  lines: InvoiceLineInput[];
  discountCents?: number;
  taxBps?: number;
}): InvoiceTotals {
  const lines = input.lines.map((line) => ({
    ...line,
    lineCents: lineAmountCents(line.quantityMilli, line.unitPriceCents),
  }));
  const subtotalCents = lines.reduce((sum, line) => {
    const next = sum + line.lineCents;
    if (!Number.isSafeInteger(next) || next > MAX_SAFE_CENTS) {
      throw new RangeError("Subtotal is too large.");
    }
    return next;
  }, 0);
  const discountCents = Math.min(Math.max(input.discountCents ?? 0, 0), subtotalCents);
  const taxable = subtotalCents - discountCents;
  const taxBps = Math.min(Math.max(input.taxBps ?? 0, 0), 10_000);
  const taxCents = divRound(taxable * taxBps, 10_000);
  const totalCents = taxable + taxCents;
  if (totalCents > MAX_SAFE_CENTS) {
    throw new RangeError("Total is too large.");
  }
  return { lines, subtotalCents, discountCents, taxBps, taxCents, totalCents };
}
