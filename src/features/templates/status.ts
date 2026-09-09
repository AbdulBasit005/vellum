export function templateStatusLabel(status: string) {
  switch (status) {
    case "DRAFT":
      return "Draft";
    case "PUBLISHED":
      return "Published";
    case "ARCHIVED":
      return "Archived";
    default:
      return status;
  }
}

export function templateStatusTone(status: string): "neutral" | "seal" | "warning" {
  if (status === "PUBLISHED") return "seal";
  if (status === "DRAFT") return "warning";
  return "neutral";
}
