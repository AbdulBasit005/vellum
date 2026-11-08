import type { QuotationStatus } from "@/features/quotations/schema";

export function quotationStatusLabel(status: string) {
  switch (status) {
    case "DRAFT":
      return "Draft";
    case "ISSUED":
      return "Issued";
    case "ACCEPTED":
      return "Accepted";
    case "DECLINED":
      return "Declined";
    case "VOID":
      return "Void";
    default:
      return status;
  }
}

export function quotationStatusTone(
  status: string,
): "neutral" | "seal" | "success" | "warning" | "danger" {
  switch (status) {
    case "ISSUED":
      return "seal";
    case "ACCEPTED":
      return "success";
    case "DECLINED":
      return "warning";
    case "VOID":
      return "danger";
    default:
      return "neutral";
  }
}

export function isDraftQuotation(status: string): status is "DRAFT" {
  return status === "DRAFT";
}

export function canAcceptOrDeclineQuotation(status: string) {
  return status === "ISSUED";
}

export function canVoidQuotation(status: string) {
  return status === "ISSUED" || status === "ACCEPTED" || status === "DECLINED";
}

export function quotationActivityLabel(action: string) {
  switch (action) {
    case "quotation.created":
      return "Quotation created";
    case "quotation.edited":
      return "Draft edited";
    case "quotation.issued":
      return "Quotation issued";
    case "quotation.accepted":
      return "Quotation accepted";
    case "quotation.declined":
      return "Quotation declined";
    case "quotation.voided":
      return "Quotation voided";
    case "quotation.pdf_downloaded":
      return "PDF downloaded";
    default:
      return action;
  }
}

export function isQuotationStatus(value: string): value is QuotationStatus {
  return (
    value === "DRAFT" ||
    value === "ISSUED" ||
    value === "ACCEPTED" ||
    value === "DECLINED" ||
    value === "VOID"
  );
}
