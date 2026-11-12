export const ENTITLEMENT_KEYS = [
  "clients.max",
  "contracts.create",
  "contracts.issue",
  "contracts.send",
  "templates.write",
  "templates.library",
  "invoices.create",
  "invoices.issue",
  "quotations.create",
  "quotations.issue",
  "payments.record",
  "employees.read",
  "employees.write",
  "branding.custom",
  "members.invite",
  "members.max",
  "audit.read",
  "documents.upload",
] as const;

export type EntitlementKey = (typeof ENTITLEMENT_KEYS)[number];
export type EntitlementValue = boolean | number;
export type Entitlements = Record<EntitlementKey, EntitlementValue>;

export const FREE_ENTITLEMENTS: Entitlements = {
  "clients.max": 25,
  "contracts.create": true,
  "contracts.issue": true,
  "contracts.send": false,
  "templates.write": true,
  "templates.library": true,
  "invoices.create": true,
  "invoices.issue": false,
  "quotations.create": true,
  "quotations.issue": false,
  "payments.record": false,
  "employees.read": false,
  "employees.write": false,
  "branding.custom": false,
  "members.invite": true,
  "members.max": 2,
  "audit.read": false,
  "documents.upload": false,
};

export const PRO_ENTITLEMENTS: Entitlements = {
  "clients.max": -1,
  "contracts.create": true,
  "contracts.issue": true,
  "contracts.send": true,
  "templates.write": true,
  "templates.library": true,
  "invoices.create": true,
  "invoices.issue": true,
  "quotations.create": true,
  "quotations.issue": true,
  "payments.record": true,
  "employees.read": false,
  "employees.write": false,
  "branding.custom": true,
  "members.invite": true,
  "members.max": 10,
  "audit.read": false,
  "documents.upload": true,
};

export const BUSINESS_ENTITLEMENTS: Entitlements = {
  "clients.max": -1,
  "contracts.create": true,
  "contracts.issue": true,
  "contracts.send": true,
  "templates.write": true,
  "templates.library": true,
  "invoices.create": true,
  "invoices.issue": true,
  "quotations.create": true,
  "quotations.issue": true,
  "payments.record": true,
  "employees.read": true,
  "employees.write": true,
  "branding.custom": true,
  "members.invite": true,
  "members.max": -1,
  "audit.read": true,
  "documents.upload": true,
};

/** Paid-feature write keys denied when org accessStatus is RESTRICTED or SUSPENDED. */
export const RESTRICTED_DENIED_KEYS: readonly EntitlementKey[] = [
  "contracts.create",
  "contracts.issue",
  "contracts.send",
  "templates.write",
  "invoices.create",
  "invoices.issue",
  "quotations.create",
  "quotations.issue",
  "payments.record",
  "employees.write",
  "branding.custom",
  "members.invite",
  "documents.upload",
];

export function parseEntitlementsJson(json: string): Entitlements {
  const parsed: unknown = JSON.parse(json);
  if (!parsed || typeof parsed !== "object") return { ...FREE_ENTITLEMENTS };
  const record = parsed as Record<string, unknown>;
  const result = { ...FREE_ENTITLEMENTS };
  for (const key of ENTITLEMENT_KEYS) {
    const value = record[key];
    if (typeof value === "boolean" || typeof value === "number") {
      result[key] = value;
    }
  }
  return result;
}

export function applyRestrictedOverride(entitlements: Entitlements): Entitlements {
  const next = { ...entitlements };
  for (const key of RESTRICTED_DENIED_KEYS) {
    next[key] = false;
  }
  return next;
}

export function entitlementAllows(value: EntitlementValue): boolean {
  if (typeof value === "boolean") return value;
  return value !== 0;
}
