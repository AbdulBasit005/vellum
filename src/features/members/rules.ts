import { hasPermission, isRole, type Role } from "@/lib/permissions";
import { isAssignableRole } from "@/features/members/schema";

/**
 * Team mutation rules on top of members:manage / org:manage.
 * Does not invent new roles — only constrains OWNER-target operations.
 */
export function canManageMembers(role: Role) {
  return hasPermission(role, "members:manage");
}

/** ADMIN cannot create or promote anyone to OWNER. */
export function canAssignRole(actorRole: Role, nextRole: Role) {
  if (!canManageMembers(actorRole)) return false;
  if (nextRole === "OWNER") return actorRole === "OWNER";
  return isAssignableRole(nextRole);
}

/** ADMIN cannot modify an OWNER membership at all. */
export function canModifyMember(actorRole: Role, targetRole: Role) {
  if (!canManageMembers(actorRole)) return false;
  if (targetRole === "OWNER") return actorRole === "OWNER";
  return true;
}

export function parseMembershipRole(value: string): Role | null {
  return isRole(value) ? value : null;
}
