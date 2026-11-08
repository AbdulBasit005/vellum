export const ACTIVITY_PAGE_SIZE = 50;

export const ACTIVITY_ENTITY_TYPES = [
  "client",
  "contract",
  "template",
  "invoice",
  "quotation",
  "payment",
  "employee",
  "salary_slip",
  "organization",
  "membership",
  "invitation",
] as const;

export type ActivityEntityType = (typeof ACTIVITY_ENTITY_TYPES)[number];

export const ACTIVITY_ACTIONS = [
  "organization.created",
  "client.created",
  "client.edited",
  "client.contact_added",
  "client.note_added",
  "document.uploaded",
  "template.created",
  "template.edited",
  "template.published",
  "template.version_created",
  "template.archived",
  "template.variable_added",
  "template.clause_added",
  "contract.created",
  "contract.edited",
  "contract.issued",
  "contract.version_created",
  "contract.completed",
  "contract.cancelled",
  "contract.pdf_downloaded",
  "contract.signed_pdf_downloaded",
  "signing_request.created",
  "signing_request.sent",
  "signing_request.viewed",
  "signing_request.accepted",
  "signing_request.declined",
  "signing_request.revoked",
  "signing_request.expired",
  "signing_request.consented",
  "signing_request.pdf_downloaded",
  "signature.started",
  "signature.completed",
  "invoice.created",
  "invoice.edited",
  "invoice.issued",
  "invoice.voided",
  "invoice.pdf_downloaded",
  "invoice.payment_recorded",
  "invoice.payment_reversed",
  "quotation.created",
  "quotation.edited",
  "quotation.issued",
  "quotation.accepted",
  "quotation.declined",
  "quotation.voided",
  "quotation.pdf_downloaded",
  "payment.recorded",
  "payment.reversed",
  "payment.receipt_downloaded",
  "member.invited",
  "member.invite_resent",
  "member.invite_cancelled",
  "member.joined",
  "member.role_changed",
  "member.revoked",
  "organization.updated",
  "organization.branding_updated",
  "organization.logo_updated",
  "organization.logo_removed",
  "organization.texture_updated",
  "organization.texture_removed",
  "employee.created",
  "employee.edited",
  "salary_slip.created",
  "salary_slip.pdf_downloaded",
] as const;

export type ActivityAction = (typeof ACTIVITY_ACTIONS)[number];

export type ActivityListQuery = {
  from?: string;
  to?: string;
  actorUserId?: string;
  action?: string;
  entityType?: string;
  cursor?: string;
};

export function isActivityEntityType(value: string): value is ActivityEntityType {
  return (ACTIVITY_ENTITY_TYPES as readonly string[]).includes(value);
}

export function isActivityAction(value: string): value is ActivityAction {
  return (ACTIVITY_ACTIONS as readonly string[]).includes(value);
}

export function parseDayStartUtc(value: string | undefined): Date | null {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function parseDayEndUtc(value: string | undefined): Date | null {
  const start = parseDayStartUtc(value);
  if (!start) return null;
  return new Date(start.getTime() + 24 * 60 * 60 * 1000);
}

export function encodeActivityCursor(row: { createdAt: Date; id: string }) {
  return Buffer.from(`${row.createdAt.toISOString()}|${row.id}`, "utf8").toString("base64url");
}

export function decodeActivityCursor(raw: string | undefined) {
  if (!raw) return null;
  try {
    const decoded = Buffer.from(raw, "base64url").toString("utf8");
    const sep = decoded.lastIndexOf("|");
    if (sep <= 0) return null;
    const createdAt = new Date(decoded.slice(0, sep));
    const id = decoded.slice(sep + 1);
    if (Number.isNaN(createdAt.getTime()) || !id || id.length > 64) return null;
    return { createdAt, id };
  } catch {
    return null;
  }
}
