import type { ContractStatus } from "@/features/contracts/schema";

export function contractStatusLabel(status: string) {
  switch (status) {
    case "DRAFT":
      return "Draft";
    case "ACTIVE":
      return "Active";
    case "COMPLETED":
      return "Completed";
    case "CANCELLED":
      return "Cancelled";
    default:
      return status;
  }
}

export function contractStatusTone(status: string): "neutral" | "seal" | "success" | "danger" {
  switch (status) {
    case "ACTIVE":
      return "seal";
    case "COMPLETED":
      return "success";
    case "CANCELLED":
      return "danger";
    default:
      return "neutral";
  }
}

export function isDraftStatus(status: string): status is ContractStatus {
  return status === "DRAFT";
}
