import type { Permission } from "@/lib/permissions";
import type { EntitlementKey } from "@/server/billing/entitlements";

/**
 * Map RBAC write permissions to billing entitlements.
 * Read permissions are not gated by plan (RESTRICTED still allows reads).
 */
export function entitlementForPermission(permission: Permission): EntitlementKey | null {
  switch (permission) {
    case "contracts:write":
      return "contracts.create";
    case "contracts:send":
      return "contracts.send";
    case "templates:write":
      return "templates.write";
    case "invoices:write":
      return "invoices.create";
    case "quotations:write":
      return "quotations.create";
    case "payments:record":
      return "payments.record";
    case "employees:read":
      return "employees.read";
    case "employees:write":
      return "employees.write";
    case "documents:write":
      return "documents.upload";
    case "audit:read":
      return "audit.read";
    case "members:manage":
      return "members.invite";
    default:
      return null;
  }
}
