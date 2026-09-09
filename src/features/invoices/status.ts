import type { InvoiceStatus, InvoiceStoredStatus } from "@/features/invoices/schema";

export function startOfUtcDay(value: Date) {
  return new Date(Date.UTC(value.getUTCFullYear(), value.getUTCMonth(), value.getUTCDate()));
}

export function invoiceDisplayStatus(
  invoice: { status: string; dueAt: Date | null },
  now = new Date(),
): InvoiceStatus {
  if (invoice.status === "ISSUED" && invoice.dueAt && invoice.dueAt.getTime() < startOfUtcDay(now).getTime()) {
    return "OVERDUE";
  }
  return invoice.status as InvoiceStatus;
}

export function invoiceStatusLabel(status: string) {
  switch (status) {
    case "DRAFT":
      return "Draft";
    case "ISSUED":
      return "Issued";
    case "PARTIALLY_PAID":
      return "Partially paid";
    case "PAID":
      return "Paid";
    case "OVERDUE":
      return "Overdue";
    case "VOID":
      return "Void";
    default:
      return status;
  }
}

export function invoiceStatusTone(
  status: string,
): "neutral" | "seal" | "success" | "warning" | "danger" {
  switch (status) {
    case "ISSUED":
      return "seal";
    case "PAID":
      return "success";
    case "PARTIALLY_PAID":
    case "OVERDUE":
      return "warning";
    case "VOID":
      return "danger";
    default:
      return "neutral";
  }
}

export function isDraftInvoice(status: string): status is InvoiceStoredStatus {
  return status === "DRAFT";
}

export function invoiceActivityLabel(action: string) {
  switch (action) {
    case "invoice.created":
      return "Invoice created";
    case "invoice.edited":
      return "Draft edited";
    case "invoice.issued":
      return "Invoice issued";
    case "invoice.voided":
      return "Invoice voided";
    case "invoice.pdf_downloaded":
      return "PDF downloaded";
    case "invoice.payment_recorded":
      return "Payment recorded";
    case "invoice.payment_reversed":
      return "Payment reversed";
    default:
      return action;
  }
}
