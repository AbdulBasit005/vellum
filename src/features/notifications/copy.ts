import { formatDate, formatMoney } from "@/lib/format";
import type { NotificationKind } from "@/features/notifications/kinds";
import type { NotificationPayload } from "@/features/notifications/payload";

function resource(payload: NotificationPayload) {
  if (payload.number) return payload.number;
  if (payload.title) return payload.title;
  if (payload.name) return payload.name;
  return "a record";
}

export type NotificationAudience = "member" | "portal";

export function notificationCopy(
  kind: NotificationKind,
  payload: NotificationPayload,
  audience: NotificationAudience = "member",
) {
  const label = resource(payload);
  const organization = payload.organizationName ?? "Your organization";
  if (audience === "portal") {
    switch (kind) {
      case "contract.issued":
        return {
          title: "Contract issued",
          body: `${label} is ready to review.`,
          subject: `Contract issued: ${label}`,
          text: `${organization} issued ${label}. Use the invitation you already received to review it.`,
        };
      case "contract.signed":
        return {
          title: "Contract signed",
          body: `${label} has been signed.`,
          subject: `Contract signed: ${label}`,
          text: `${label} has been signed. Keep this email for your records.`,
        };
      case "invoice.issued": {
        const total =
          payload.totalCents != null
            ? ` for ${formatMoney(payload.totalCents, payload.currency ?? "USD")}`
            : "";
        return {
          title: "Invoice issued",
          body: `${label} was issued${total}.`,
          subject: `Invoice issued: ${label}`,
          text: `${organization} issued ${label}${total}.`,
        };
      }
      case "invoice.overdue":
        return {
          title: "Invoice overdue",
          body: payload.dueAt ? `${label} was due ${formatDate(payload.dueAt)}.` : `${label} is overdue.`,
          subject: `Invoice overdue: ${label}`,
          text: `${label} is overdue${payload.dueAt ? ` (due ${formatDate(payload.dueAt)})` : ""}. Contact ${organization} if you have questions.`,
        };
      case "payment.recorded": {
        const amount =
          payload.amountCents != null
            ? formatMoney(payload.amountCents, payload.currency ?? "USD")
            : "A payment";
        return {
          title: "Payment recorded",
          body: `${amount} recorded${payload.number ? ` as ${payload.number}` : ""}.`,
          subject: `Payment recorded${payload.number ? `: ${payload.number}` : ""}`,
          text: `${organization} recorded ${amount}${payload.number ? ` (${payload.number})` : ""}.`,
        };
      }
      case "signing_request.expiring":
        return {
          title: "Signing invitation expiring",
          body: payload.expiresAt
            ? `The invitation for ${label} expires ${formatDate(payload.expiresAt)}.`
            : `The invitation for ${label} expires soon.`,
          subject: `Signing invitation expiring: ${label}`,
          text: `The signing invitation for ${label} expires soon. Use the invitation link you already received, or contact ${organization}.`,
        };
      case "signing_request.sent":
        return {
          title: "Contract ready to review",
          body: `${label} is ready to review and sign.`,
          subject: `Review and sign: ${label}`,
          text: `${organization} sent you ${label} to review and sign.`,
        };
      case "contract.expiring":
        return {
          title: "Contract expiring",
          body: payload.endDate ? `${label} ends ${formatDate(payload.endDate)}.` : `${label} ends soon.`,
          subject: `Contract expiring: ${label}`,
          text: `${label} ends soon${payload.endDate ? ` (${formatDate(payload.endDate)})` : ""}. Contact ${organization} if you have questions.`,
        };
      default:
        break;
    }
  }
  switch (kind) {
    case "contract.issued":
      return {
        title: "Contract issued",
        body: `${label} is ready for the client.`,
        subject: `Contract issued: ${label}`,
        text: `${organization} issued ${label}. Open the app to review it.`,
      };
    case "contract.viewed":
      return {
        title: "Contract viewed",
        body: `A client opened ${label}.`,
        subject: `Client viewed ${label}`,
        text: `A client viewed ${label}. Open the app to follow the signing request.`,
      };
    case "contract.signed":
      return {
        title: "Contract signed",
        body: `${label} has been signed.`,
        subject: `Contract signed: ${label}`,
        text: `${label} has been signed. Open the app to download the signed document.`,
      };
    case "contract.declined":
      return {
        title: "Contract declined",
        body: `A client declined ${label}.`,
        subject: `Contract declined: ${label}`,
        text: `A client declined ${label}. Open the app to review the invitation.`,
      };
    case "invoice.issued": {
      const total =
        payload.totalCents != null
          ? ` for ${formatMoney(payload.totalCents, payload.currency ?? "USD")}`
          : "";
      return {
        title: "Invoice issued",
        body: `${label} was issued${total}.`,
        subject: `Invoice issued: ${label}`,
        text: `${payload.organizationName ?? "Your organization"} issued ${label}${total}.`,
      };
    }
    case "invoice.overdue":
      return {
        title: "Invoice overdue",
        body: payload.dueAt ? `${label} was due ${formatDate(payload.dueAt)}.` : `${label} is overdue.`,
        subject: `Invoice overdue: ${label}`,
        text: `${label} is overdue${payload.dueAt ? ` (due ${formatDate(payload.dueAt)})` : ""}.`,
      };
    case "payment.recorded": {
      const amount =
        payload.amountCents != null
          ? formatMoney(payload.amountCents, payload.currency ?? "USD")
          : "A payment";
      return {
        title: "Payment recorded",
        body: `${amount} recorded${payload.number ? ` as ${payload.number}` : ""}.`,
        subject: `Payment recorded${payload.number ? `: ${payload.number}` : ""}`,
        text: `${amount} was recorded${payload.number ? ` (${payload.number})` : ""}.`,
      };
    }
    case "payment.reversed":
      return {
        title: "Payment reversed",
        body: payload.number ? `${payload.number} was reversed.` : "A payment was reversed.",
        subject: `Payment reversed${payload.number ? `: ${payload.number}` : ""}`,
        text: payload.number ? `${payload.number} was reversed.` : "A recorded payment was reversed.",
      };
    case "signing_request.expiring":
      return {
        title: "Signing invitation expiring",
        body: payload.expiresAt
          ? `The invitation for ${label} expires ${formatDate(payload.expiresAt)}.`
          : `The invitation for ${label} expires soon.`,
        subject: `Signing invitation expiring: ${label}`,
        text: `The signing invitation for ${label} expires soon. Use the invitation link you already received, or contact ${payload.organizationName ?? "the organization"}.`,
      };
    case "signing_request.sent":
      return {
        title: "Signing invitation sent",
        body: `${label} was sent to the client.`,
        subject: `Signing invitation sent: ${label}`,
        text: `${organization} sent a signing invitation for ${label}. Open the app to follow the request.`,
      };
    case "contract.expiring":
      return {
        title: "Contract expiring",
        body: payload.endDate ? `${label} ends ${formatDate(payload.endDate)}.` : `${label} ends soon.`,
        subject: `Contract expiring: ${label}`,
        text: `${label} ends soon${payload.endDate ? ` (${formatDate(payload.endDate)})` : ""}.`,
      };
    case "member.invited":
      return {
        title: "Team invitation sent",
        body: `${label} was invited to the organization.`,
        subject: `Team invitation: ${label}`,
        text: `${label} was invited to ${organization}.`,
      };
    case "member.invite_resent":
      return {
        title: "Team invitation resent",
        body: `The invitation for ${label} was resent.`,
        subject: `Team invitation resent: ${label}`,
        text: `The invitation for ${label} was resent.`,
      };
    case "member.joined":
      return {
        title: "Team member joined",
        body: `${label} joined the organization.`,
        subject: `Team member joined: ${label}`,
        text: `${label} joined ${organization}.`,
      };
    case "member.role_changed":
      return {
        title: "Member role changed",
        body: `${label}'s role was updated.`,
        subject: `Member role changed: ${label}`,
        text: `${label}'s role was updated in ${organization}.`,
      };
    case "member.revoked":
      return {
        title: "Member removed",
        body: `${label} was removed from the organization.`,
        subject: `Member removed: ${label}`,
        text: `${label} was removed from ${organization}.`,
      };
  }
}
