import { MAX_SAFE_CENTS } from "@/features/invoices/money";

export type QuotationPackageLine = {
  title: string;
  quantity: number;
  unitLabel: string;
  unitPriceCents: number;
  note?: string;
  objective?: string;
};

export type QuotationPackageLineWithTotal = QuotationPackageLine & {
  lineCents: number;
};

export type QuotationTotals = {
  packages: QuotationPackageLineWithTotal[];
  subtotalCents: number;
  serviceChargeCents: number;
  totalCents: number;
};

export function packageLineCents(quantity: number, unitPriceCents: number) {
  if (quantity === 0 || unitPriceCents === 0) return 0;
  if (unitPriceCents > 0 && quantity > Number.MAX_SAFE_INTEGER / unitPriceCents) {
    throw new RangeError("Package amount is too large.");
  }
  const cents = quantity * unitPriceCents;
  if (!Number.isSafeInteger(cents) || cents > MAX_SAFE_CENTS) {
    throw new RangeError("Package amount is too large.");
  }
  return cents;
}

export function calculateQuotationTotals(input: {
  packages: QuotationPackageLine[];
  serviceChargeCents?: number;
}): QuotationTotals {
  const packages = input.packages.map((pkg) => ({
    ...pkg,
    lineCents: packageLineCents(pkg.quantity, pkg.unitPriceCents),
  }));
  const subtotalCents = packages.reduce((sum, pkg) => {
    const next = sum + pkg.lineCents;
    if (!Number.isSafeInteger(next) || next > MAX_SAFE_CENTS) {
      throw new RangeError("Subtotal is too large.");
    }
    return next;
  }, 0);
  const serviceChargeCents = Math.max(input.serviceChargeCents ?? 0, 0);
  if (serviceChargeCents > MAX_SAFE_CENTS) {
    throw new RangeError("Service charge is too large.");
  }
  const totalCents = subtotalCents + serviceChargeCents;
  if (!Number.isSafeInteger(totalCents) || totalCents > MAX_SAFE_CENTS) {
    throw new RangeError("Total is too large.");
  }
  return { packages, subtotalCents, serviceChargeCents, totalCents };
}
