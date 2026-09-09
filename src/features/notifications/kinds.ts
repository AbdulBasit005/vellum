import type { Permission } from "@/lib/permissions";

export const NOTIFICATION_KINDS = [
  "contract.issued",
  "contract.viewed",
  "contract.signed",
  "contract.declined",
  "invoice.issued",
  "invoice.overdue",
  "payment.recorded",
  "payment.reversed",
  "signing_request.expiring",
  "signing_request.sent",
  "contract.expiring",
  "member.invited",
  "member.invite_resent",
  "member.joined",
  "member.role_changed",
  "member.revoked",
] as const;

export type NotificationKind = (typeof NOTIFICATION_KINDS)[number];

export function isNotificationKind(value: string): value is NotificationKind {
  return (NOTIFICATION_KINDS as readonly string[]).includes(value);
}

export function permissionForKind(kind: NotificationKind): Permission {
  switch (kind) {
    case "invoice.issued":
    case "invoice.overdue":
      return "invoices:read";
    case "payment.recorded":
    case "payment.reversed":
      return "payments:read";
    case "member.invited":
    case "member.invite_resent":
    case "member.joined":
    case "member.role_changed":
    case "member.revoked":
      return "members:manage";
    default:
      return "contracts:read";
  }
}

export const CONTRACT_EXPIRING_WINDOW_DAYS = 14;
export const SIGNING_EXPIRING_WINDOW_HOURS = 48;
export const NOTIFICATION_JOB_BATCH_SIZE = 25;
export const NOTIFICATION_MAX_ATTEMPTS = 8;
