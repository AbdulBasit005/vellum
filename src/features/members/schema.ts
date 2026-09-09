import { z } from "zod";

export const MEMBERSHIP_STATUSES = ["ACTIVE", "REVOKED"] as const;
export type MembershipStatus = (typeof MEMBERSHIP_STATUSES)[number];

export const INVITATION_STATUSES = ["PENDING", "ACCEPTED", "CANCELLED", "EXPIRED"] as const;
export type InvitationStatus = (typeof INVITATION_STATUSES)[number];

/** Roles that may be assigned via invite or role change by managers (OWNER grant is OWNER-only). */
export const ASSIGNABLE_ROLES = ["ADMIN", "MEMBER", "VIEWER"] as const;
export type AssignableRole = (typeof ASSIGNABLE_ROLES)[number];

export const INVITE_EXPIRY_DAYS = 7;
export const MEMBERS_PAGE_SIZE = 50;

export const inviteMemberSchema = z.object({
  email: z.string().trim().email("Enter a valid email address.").max(254),
  role: z.enum(ASSIGNABLE_ROLES),
});

export type InviteMemberInput = z.infer<typeof inviteMemberSchema>;

export const changeMemberRoleSchema = z.object({
  role: z.enum(["OWNER", "ADMIN", "MEMBER", "VIEWER"]),
});

export type ChangeMemberRoleInput = z.infer<typeof changeMemberRoleSchema>;

export function normalizeEmail(email: string) {
  return email.trim().toLowerCase();
}

export function isAssignableRole(value: string): value is AssignableRole {
  return (ASSIGNABLE_ROLES as readonly string[]).includes(value);
}
