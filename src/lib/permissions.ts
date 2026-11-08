export const ROLES = ["OWNER", "ADMIN", "MEMBER", "VIEWER"] as const;
export type Role = (typeof ROLES)[number];

export const PERMISSIONS = [
  "org:manage",
  "members:manage",
  "clients:read",
  "clients:write",
  "contracts:read",
  "contracts:write",
  "contracts:send",
  "templates:read",
  "templates:write",
  "invoices:read",
  "invoices:write",
  "quotations:read",
  "quotations:write",
  "payments:read",
  "payments:record",
  "employees:read",
  "employees:write",
  "documents:read",
  "documents:write",
  "audit:read",
] as const;

export type Permission = (typeof PERMISSIONS)[number];

const ROLE_PERMISSIONS: Record<Role, readonly Permission[]> = {
  OWNER: PERMISSIONS,
  ADMIN: PERMISSIONS.filter((permission) => permission !== "org:manage"),
  MEMBER: [
    "clients:read",
    "clients:write",
    "contracts:read",
    "contracts:write",
    "contracts:send",
    "templates:read",
    "templates:write",
    "invoices:read",
    "invoices:write",
    "quotations:read",
    "quotations:write",
    "payments:read",
    "payments:record",
    "employees:read",
    "employees:write",
    "documents:read",
    "documents:write",
  ],
  VIEWER: [
    "clients:read",
    "contracts:read",
    "templates:read",
    "invoices:read",
    "quotations:read",
    "payments:read",
    "employees:read",
    "documents:read",
    "audit:read",
  ],
};

export function isRole(value: string | null | undefined): value is Role {
  return ROLES.includes(value as Role);
}

export function hasPermission(role: Role, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role].includes(permission);
}

export function permissionsFor(role: Role): readonly Permission[] {
  return ROLE_PERMISSIONS[role];
}
