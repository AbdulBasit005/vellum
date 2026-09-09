const ALLOWED_KEYS = new Set([
  "title",
  "name",
  "number",
  "version",
  "amountCents",
  "totalCents",
  "dueAt",
  "expiresAt",
  "endDate",
  "href",
  "clientName",
  "organizationName",
  "currency",
]);

const DENY = /token|password|secret|hash|sha256|ip|useragent|user-agent|authorization|cookie|evidence/i;

export type NotificationPayload = {
  title?: string;
  name?: string;
  number?: string;
  version?: number;
  amountCents?: number;
  totalCents?: number;
  dueAt?: string;
  expiresAt?: string;
  endDate?: string;
  href?: string;
  clientName?: string;
  organizationName?: string;
  currency?: string;
};

export function sanitizeNotificationPayload(input: Record<string, unknown>): NotificationPayload {
  const payload: NotificationPayload = {};
  for (const [key, value] of Object.entries(input)) {
    if (DENY.test(key) || !ALLOWED_KEYS.has(key)) continue;
    if (key === "href") {
      if (typeof value !== "string") continue;
      const href = value.trim();
      if (!href.startsWith("/") || href.startsWith("//") || /token|secret|hash/i.test(href)) continue;
      payload.href = href.slice(0, 200);
      continue;
    }
    if (key === "version" || key === "amountCents" || key === "totalCents") {
      if (typeof value === "number" && Number.isFinite(value)) {
        payload[key] = value;
      }
      continue;
    }
    if (typeof value === "string") {
      const trimmed = value.trim().slice(0, 160);
      if (trimmed) {
        (payload as Record<string, string>)[key] = trimmed;
      }
    }
  }
  return payload;
}

export function payloadContainsSecrets(value: unknown) {
  return /token|password|secret|sha256|user-agent|useragent|"ip"|evidence/i.test(JSON.stringify(value));
}
