export const RATE_LIMIT_POLICIES = {
  signInIp: {
    limit: 20,
    windowMs: 15 * 60 * 1000,
    reason: "Credential stuffing from one network; high enough for shared NAT.",
  },
  signInIdentity: {
    limit: 8,
    windowMs: 15 * 60 * 1000,
    reason: "Same account attacked from many IPs; allows a few typos.",
  },
  signUpIp: {
    limit: 5,
    windowMs: 60 * 60 * 1000,
    reason: "Automated registration from one network.",
  },
  signUpIdentity: {
    limit: 3,
    windowMs: 60 * 60 * 1000,
    reason: "Repeated signup of the same email.",
  },
  portalIp: {
    limit: 90,
    windowMs: 15 * 60 * 1000,
    reason: "Token guessing by IP. Page + PDF iframe + sign is a handful of requests.",
  },
  memberInviteOrg: {
    limit: 30,
    windowMs: 60 * 60 * 1000,
    reason: "Invite spam from one organization.",
  },
  memberInviteEmail: {
    limit: 5,
    windowMs: 60 * 60 * 1000,
    reason: "Repeated invites to the same email.",
  },
  memberInviteIp: {
    limit: 40,
    windowMs: 60 * 60 * 1000,
    reason: "Invite spam from one network.",
  },
  memberInviteAcceptIp: {
    limit: 60,
    windowMs: 15 * 60 * 1000,
    reason: "Invitation token probing by IP.",
  },
  memberInviteCancelOrg: {
    limit: 60,
    windowMs: 15 * 60 * 1000,
    reason: "Rapid cancel spam from one organization.",
  },
  teamManageIp: {
    limit: 120,
    windowMs: 15 * 60 * 1000,
    reason: "Team mutation spam (role/revoke/cancel) from one network.",
  },
} as const;

export const RATE_LIMIT_MESSAGES = {
  signIn: "Too many sign-in attempts. Try again in a few minutes.",
  signUp: "Too many accounts are being created. Try again in a few minutes.",
  portal: "Too many requests. Try again in a few minutes.",
  memberInvite: "Too many invitations are being sent. Try again in a few minutes.",
  memberInviteAccept: "Too many invitation attempts. Try again in a few minutes.",
  teamManage: "Too many team changes. Try again in a few minutes.",
} as const;
