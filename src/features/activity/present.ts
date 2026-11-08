import { formatMoney } from "@/lib/format";
import {
  ACTIVITY_ACTIONS,
  ACTIVITY_ENTITY_TYPES,
  isActivityAction,
  isActivityEntityType,
  type ActivityAction,
  type ActivityEntityType,
} from "@/features/activity/schema";

const METADATA_ALLOWLIST = new Set([
  "title",
  "name",
  "number",
  "version",
  "amountCents",
  "totalCents",
  "currency",
  "key",
  "fileName",
  "issuedVersion",
  "templateVersion",
  "email",
  "role",
  "fromRole",
  "toRole",
]);

const METADATA_DENY = /token|password|secret|hash|sha256|ip|useragent|user-agent|authorization|cookie/i;

const PORTAL_ACTIONS = new Set<string>([
  "signing_request.viewed",
  "signing_request.accepted",
  "signing_request.declined",
  "signing_request.consented",
  "signing_request.pdf_downloaded",
  "signature.started",
  "signature.completed",
]);

export type ActivityMetadataItem = {
  key: string;
  label: string;
  value: string;
};

export type PresentedActivity = {
  id: string;
  createdAt: Date;
  action: string;
  entityType: string;
  entityId: string;
  actorName: string;
  headline: string;
  href: string | null;
  metadata: ActivityMetadataItem[];
};

export function entityTypeLabel(entityType: string) {
  switch (entityType) {
    case "client":
      return "Client";
    case "contract":
      return "Contract";
    case "template":
      return "Template";
    case "invoice":
      return "Invoice";
    case "quotation":
      return "Quotation";
    case "payment":
      return "Payment";
    case "employee":
      return "Employee";
    case "salary_slip":
      return "Salary slip";
    case "organization":
      return "Organization";
    case "membership":
      return "Member";
    case "invitation":
      return "Invitation";
    default:
      return "Record";
  }
}

export function actionLabel(action: string) {
  const labels: Record<ActivityAction, string> = {
    "organization.created": "Organization created",
    "client.created": "Client created",
    "client.edited": "Client edited",
    "client.contact_added": "Contact added",
    "client.note_added": "Note added",
    "document.uploaded": "Document uploaded",
    "template.created": "Template created",
    "template.edited": "Template edited",
    "template.published": "Template published",
    "template.version_created": "Template version created",
    "template.archived": "Template archived",
    "template.variable_added": "Variable added",
    "template.clause_added": "Clause added",
    "contract.created": "Contract created",
    "contract.edited": "Contract edited",
    "contract.issued": "Contract issued",
    "contract.version_created": "Contract version created",
    "contract.completed": "Contract completed",
    "contract.cancelled": "Contract cancelled",
    "contract.pdf_downloaded": "Contract PDF downloaded",
    "contract.signed_pdf_downloaded": "Signed PDF downloaded",
    "signing_request.created": "Signing invitation created",
    "signing_request.sent": "Signing invitation sent",
    "signing_request.viewed": "Contract viewed",
    "signing_request.accepted": "Invitation accepted",
    "signing_request.declined": "Invitation declined",
    "signing_request.revoked": "Invitation revoked",
    "signing_request.expired": "Invitation expired",
    "signing_request.consented": "Consent recorded",
    "signing_request.pdf_downloaded": "Portal PDF downloaded",
    "signature.started": "Signing started",
    "signature.completed": "Contract signed",
    "invoice.created": "Invoice created",
    "invoice.edited": "Invoice edited",
    "invoice.issued": "Invoice issued",
    "invoice.voided": "Invoice voided",
    "invoice.pdf_downloaded": "Invoice PDF downloaded",
    "invoice.payment_recorded": "Payment recorded on invoice",
    "invoice.payment_reversed": "Payment reversed on invoice",
    "quotation.created": "Quotation created",
    "quotation.edited": "Quotation edited",
    "quotation.issued": "Quotation issued",
    "quotation.accepted": "Quotation accepted",
    "quotation.declined": "Quotation declined",
    "quotation.voided": "Quotation voided",
    "quotation.pdf_downloaded": "Quotation PDF downloaded",
    "payment.recorded": "Payment recorded",
    "payment.reversed": "Payment reversed",
    "payment.receipt_downloaded": "Receipt downloaded",
    "member.invited": "Team member invited",
    "member.invite_resent": "Team invitation resent",
    "member.invite_cancelled": "Team invitation cancelled",
    "member.joined": "Team member joined",
    "member.role_changed": "Member role changed",
    "member.revoked": "Team member removed",
    "organization.updated": "Organization updated",
    "organization.branding_updated": "Branding updated",
    "organization.logo_updated": "Logo updated",
    "organization.logo_removed": "Logo removed",
    "organization.texture_updated": "Background texture updated",
    "organization.texture_removed": "Background texture removed",
    "employee.created": "Employee created",
    "employee.edited": "Employee edited",
    "salary_slip.created": "Salary slip created",
    "salary_slip.pdf_downloaded": "Salary slip PDF downloaded",
  };
  return isActivityAction(action) ? labels[action] : action.replaceAll(".", " ");
}

export function parseAuditMetadata(raw: string | null): Record<string, unknown> {
  if (!raw) return {};
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    return parsed as Record<string, unknown>;
  } catch {
    return {};
  }
}

export function allowlistedMetadata(raw: Record<string, unknown>): ActivityMetadataItem[] {
  const items: ActivityMetadataItem[] = [];
  for (const [key, value] of Object.entries(raw)) {
    if (METADATA_DENY.test(key) || !METADATA_ALLOWLIST.has(key)) continue;
    const formatted = formatMetadataValue(key, value, raw);
    if (!formatted) continue;
    items.push({ key, label: metadataLabel(key), value: formatted });
  }
  return items;
}

export function presentActivityEvent(row: {
  id: string;
  action: string;
  entityType: string;
  entityId: string;
  createdAt: Date;
  metadata: string | null;
  actor: { name: string } | null;
}): PresentedActivity {
  const metadata = parseAuditMetadata(row.metadata);
  const actorName = actorLabel(row.action, row.actor?.name);
  const resource = resourceLabel(row.entityType, metadata);
  return {
    id: row.id,
    createdAt: row.createdAt,
    action: row.action,
    entityType: row.entityType,
    entityId: row.entityId,
    actorName,
    headline: headlineFor(row.action, actorName, resource),
    href: hrefFor(row.entityType, row.entityId),
    metadata: allowlistedMetadata(metadata),
  };
}

export function activityActionOptions() {
  return ACTIVITY_ACTIONS.map((action) => ({ value: action, label: actionLabel(action) }));
}

export function activityEntityTypeOptions() {
  return ACTIVITY_ENTITY_TYPES.map((entityType) => ({
    value: entityType,
    label: entityTypeLabel(entityType),
  }));
}

function actorLabel(action: string, name: string | null | undefined) {
  if (name?.trim()) return name.trim();
  if (PORTAL_ACTIONS.has(action)) return "Client";
  return "System";
}

function resourceLabel(entityType: string, metadata: Record<string, unknown>) {
  const kind = entityTypeLabel(entityType);
  const number = stringValue(metadata.number);
  const title = stringValue(metadata.title) ?? stringValue(metadata.name);
  if (number) return `${kind} ${number}`;
  if (title) return `${kind} ${title}`;
  return kind;
}

function hrefFor(entityType: string, entityId: string) {
  if (!isActivityEntityType(entityType) || entityType === "organization") return null;
  if (entityType === "membership" || entityType === "invitation") {
    return "/settings/team";
  }
  const routes: Record<Exclude<ActivityEntityType, "organization" | "membership" | "invitation">, string> = {
    client: `/clients/${entityId}`,
    contract: `/contracts/${entityId}`,
    template: `/templates/${entityId}`,
    invoice: `/invoices/${entityId}`,
    quotation: `/quotations/${entityId}`,
    payment: `/payments/${entityId}`,
    employee: `/employees/${entityId}`,
    salary_slip: `/employees/slips/${entityId}`,
  };
  return routes[entityType];
}

function headlineFor(action: string, actor: string, resource: string) {
  switch (action) {
    case "organization.created":
      return `${actor} created the organization`;
    case "client.created":
      return `${actor} created ${resource}`;
    case "client.edited":
      return `${actor} edited ${resource}`;
    case "client.contact_added":
      return `${actor} added a contact on ${resource}`;
    case "client.note_added":
      return `${actor} added a note on ${resource}`;
    case "document.uploaded":
      return `${actor} uploaded a document on ${resource}`;
    case "template.created":
      return `${actor} created ${resource}`;
    case "template.edited":
      return `${actor} edited ${resource}`;
    case "template.published":
      return `${actor} published ${resource}`;
    case "template.version_created":
      return `${actor} started a new version of ${resource}`;
    case "template.archived":
      return `${actor} archived ${resource}`;
    case "template.variable_added":
      return `${actor} added a variable on ${resource}`;
    case "template.clause_added":
      return `${actor} added a clause on ${resource}`;
    case "contract.created":
      return `${actor} created ${resource}`;
    case "contract.edited":
      return `${actor} edited ${resource}`;
    case "contract.issued":
      return `${actor} issued ${resource}`;
    case "contract.version_created":
      return `${actor} started a new version of ${resource}`;
    case "contract.completed":
      return `${actor} completed ${resource}`;
    case "contract.cancelled":
      return `${actor} cancelled ${resource}`;
    case "contract.pdf_downloaded":
      return `${actor} downloaded the PDF for ${resource}`;
    case "contract.signed_pdf_downloaded":
      return `${actor} downloaded the signed PDF for ${resource}`;
    case "signing_request.created":
      return `${actor} created a signing invitation for ${resource}`;
    case "signing_request.sent":
      return `${actor} sent ${resource} for signature`;
    case "signing_request.viewed":
      return `${actor} viewed ${resource}`;
    case "signing_request.accepted":
      return `${actor} accepted the invitation for ${resource}`;
    case "signing_request.declined":
      return `${actor} declined ${resource}`;
    case "signing_request.revoked":
      return `${actor} revoked a signing invitation for ${resource}`;
    case "signing_request.expired":
      return `Signing invitation expired for ${resource}`;
    case "signing_request.consented":
      return `${actor} consented to sign ${resource}`;
    case "signing_request.pdf_downloaded":
      return `${actor} downloaded the portal PDF for ${resource}`;
    case "signature.started":
      return `${actor} started signing ${resource}`;
    case "signature.completed":
      return `${actor} signed ${resource}`;
    case "invoice.created":
      return `${actor} created ${resource}`;
    case "invoice.edited":
      return `${actor} edited ${resource}`;
    case "invoice.issued":
      return `${actor} issued ${resource}`;
    case "invoice.voided":
      return `${actor} voided ${resource}`;
    case "invoice.pdf_downloaded":
      return `${actor} downloaded the PDF for ${resource}`;
    case "invoice.payment_recorded":
      return `${actor} recorded a payment on ${resource}`;
    case "invoice.payment_reversed":
      return `${actor} reversed a payment on ${resource}`;
    case "quotation.created":
      return `${actor} created ${resource}`;
    case "quotation.edited":
      return `${actor} edited ${resource}`;
    case "quotation.issued":
      return `${actor} issued ${resource}`;
    case "quotation.accepted":
      return `${actor} accepted ${resource}`;
    case "quotation.declined":
      return `${actor} declined ${resource}`;
    case "quotation.voided":
      return `${actor} voided ${resource}`;
    case "quotation.pdf_downloaded":
      return `${actor} downloaded the PDF for ${resource}`;
    case "payment.recorded":
      return `${actor} recorded ${resource}`;
    case "payment.reversed":
      return `${actor} reversed ${resource}`;
    case "payment.receipt_downloaded":
      return `${actor} downloaded the receipt for ${resource}`;
    case "member.invited":
      return `${actor} invited ${resource}`;
    case "member.invite_resent":
      return `${actor} resent an invitation for ${resource}`;
    case "member.invite_cancelled":
      return `${actor} cancelled an invitation for ${resource}`;
    case "member.joined":
      return `${actor} joined the organization`;
    case "member.role_changed":
      return `${actor} changed the role for ${resource}`;
    case "member.revoked":
      return `${actor} removed ${resource}`;
    case "organization.updated":
      return `${actor} updated organization settings`;
    case "organization.branding_updated":
      return `${actor} updated organization branding`;
    case "organization.logo_updated":
      return `${actor} updated the organization logo`;
    case "organization.logo_removed":
      return `${actor} removed the organization logo`;
    case "organization.texture_updated":
      return `${actor} updated the document background texture`;
    case "organization.texture_removed":
      return `${actor} removed the document background texture`;
    case "employee.created":
      return `${actor} created ${resource}`;
    case "employee.edited":
      return `${actor} edited ${resource}`;
    case "salary_slip.created":
      return `${actor} created ${resource}`;
    case "salary_slip.pdf_downloaded":
      return `${actor} downloaded the PDF for ${resource}`;
    default:
      return `${actor} · ${actionLabel(action)} · ${resource}`;
  }
}

function metadataLabel(key: string) {
  switch (key) {
    case "title":
      return "Title";
    case "name":
      return "Name";
    case "number":
      return "Number";
    case "version":
      return "Version";
    case "amountCents":
      return "Amount";
    case "totalCents":
      return "Total";
    case "currency":
      return "Currency";
    case "key":
      return "Key";
    case "fileName":
      return "File";
    case "issuedVersion":
      return "Issued version";
    case "templateVersion":
      return "Template version";
    case "email":
      return "Email";
    case "role":
      return "Role";
    case "fromRole":
      return "From role";
    case "toRole":
      return "To role";
    default:
      return key;
  }
}

function formatMetadataValue(key: string, value: unknown, metadata: Record<string, unknown> = {}) {
  if (key === "amountCents" || key === "totalCents") {
    if (typeof value !== "number" || !Number.isInteger(value)) return null;
    const currency = typeof metadata.currency === "string" && metadata.currency ? metadata.currency : "USD";
    return formatMoney(value, currency);
  }
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  if (typeof value === "string") {
    const trimmed = value.trim();
    return trimmed ? trimmed.slice(0, 160) : null;
  }
  return null;
}

function stringValue(value: unknown) {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed ? trimmed.slice(0, 160) : null;
}
