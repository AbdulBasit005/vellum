export type PaymentReceiptSnapshot = {
  paymentId: string;
  number: string;
  status: string;
  amountCents: number;
  currency: string;
  method: string;
  receivedAt: Date;
  reference: string | null;
  notes: string | null;
  organizationName: string;
  clientName: string;
  clientCompany: string | null;
  invoiceId: string;
  invoiceNumber: string;
  invoiceTotalCents: number;
  invoiceVersion: number;
  recordedByName: string;
  balanceAfterCents: number;
  reversedAt: Date | null;
  reversalReason: string | null;
  createdAt: Date;
};

export function receiptFromPayment(row: PaymentReceiptSnapshot): PaymentReceiptSnapshot {
  return row;
}
