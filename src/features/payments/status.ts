import type { PaymentStatus } from "@/features/payments/schema";

export function paymentStatusLabel(status: string) {
  switch (status) {
    case "RECORDED":
      return "Recorded";
    case "REVERSED":
      return "Reversed";
    default:
      return status;
  }
}

export function paymentStatusTone(status: string): "success" | "danger" | "neutral" {
  if (status === "RECORDED") return "success";
  if (status === "REVERSED") return "danger";
  return "neutral";
}

export function paymentMethodLabel(method: string) {
  switch (method) {
    case "BANK_TRANSFER":
      return "Bank transfer";
    case "CARD":
      return "Card";
    case "CASH":
      return "Cash";
    case "CHECK":
      return "Check";
    case "OTHER":
      return "Other";
    default:
      return method;
  }
}

export function isRecordedPayment(status: string): status is PaymentStatus {
  return status === "RECORDED";
}

export function paymentActivityLabel(action: string) {
  switch (action) {
    case "payment.recorded":
    case "invoice.payment_recorded":
      return "Payment recorded";
    case "payment.reversed":
    case "invoice.payment_reversed":
      return "Payment reversed";
    case "payment.receipt_downloaded":
      return "Receipt downloaded";
    default:
      return action;
  }
}
