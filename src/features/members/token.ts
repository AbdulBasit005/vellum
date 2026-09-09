import { createHash, randomBytes } from "node:crypto";

/** Team invite tokens — separate from portal signing tokens. */
export function createMembershipInviteToken() {
  return randomBytes(32).toString("base64url");
}

export function hashMembershipInviteToken(token: string) {
  return createHash("sha256").update(`membership-invite:${token}`).digest("hex");
}

export function membershipInvitePath(token: string) {
  return `/invite/${token}`;
}
