import { clientIpFromHeaders, normalizeEmailIdentifier, rateLimitKey } from "@/server/rate-limit/keys";
import { RATE_LIMIT_MESSAGES, RATE_LIMIT_POLICIES } from "@/server/rate-limit/policies";
import { hitRateLimit, peekRateLimit, resetRateLimit } from "@/server/rate-limit/service";
import { getRateLimitStore } from "@/server/rate-limit/store";

export type RateLimitGuard =
  | { ok: true }
  | { ok: false; message: string; retryAfterSeconds: number };

function denied(message: string, retryAfterSeconds: number): RateLimitGuard {
  return { ok: false, message, retryAfterSeconds };
}

export async function checkSignInRateLimit(input: {
  email: string;
  headers: Headers | null;
}): Promise<RateLimitGuard> {
  const store = getRateLimitStore();
  const email = normalizeEmailIdentifier(input.email);
  const ipKey = rateLimitKey("signin", "ip", clientIpFromHeaders(input.headers));
  const idKey = rateLimitKey("signin", "id", email);

  const ip = await peekRateLimit(store, ipKey, RATE_LIMIT_POLICIES.signInIp.limit);
  if (!ip.allowed) return denied(RATE_LIMIT_MESSAGES.signIn, ip.retryAfterSeconds);

  const identity = await peekRateLimit(store, idKey, RATE_LIMIT_POLICIES.signInIdentity.limit);
  if (!identity.allowed) return denied(RATE_LIMIT_MESSAGES.signIn, identity.retryAfterSeconds);

  return { ok: true };
}

export async function recordSignInFailure(input: {
  email: string;
  headers: Headers | null;
}): Promise<void> {
  const store = getRateLimitStore();
  const email = normalizeEmailIdentifier(input.email);
  const ipKey = rateLimitKey("signin", "ip", clientIpFromHeaders(input.headers));
  const idKey = rateLimitKey("signin", "id", email);
  await hitRateLimit(store, ipKey, RATE_LIMIT_POLICIES.signInIp.limit, RATE_LIMIT_POLICIES.signInIp.windowMs);
  await hitRateLimit(
    store,
    idKey,
    RATE_LIMIT_POLICIES.signInIdentity.limit,
    RATE_LIMIT_POLICIES.signInIdentity.windowMs,
  );
}

export async function clearSignInIdentity(email: string): Promise<void> {
  const store = getRateLimitStore();
  await resetRateLimit(store, rateLimitKey("signin", "id", normalizeEmailIdentifier(email)));
}

export async function consumeSignUpAttempt(input: {
  email: string;
  headers: Headers | null;
}): Promise<RateLimitGuard> {
  const store = getRateLimitStore();
  const email = normalizeEmailIdentifier(input.email);
  const ipKey = rateLimitKey("signup", "ip", clientIpFromHeaders(input.headers));
  const idKey = rateLimitKey("signup", "id", email);

  const ip = await hitRateLimit(
    store,
    ipKey,
    RATE_LIMIT_POLICIES.signUpIp.limit,
    RATE_LIMIT_POLICIES.signUpIp.windowMs,
  );
  if (!ip.allowed) return denied(RATE_LIMIT_MESSAGES.signUp, ip.retryAfterSeconds);

  const identity = await hitRateLimit(
    store,
    idKey,
    RATE_LIMIT_POLICIES.signUpIdentity.limit,
    RATE_LIMIT_POLICIES.signUpIdentity.windowMs,
  );
  if (!identity.allowed) return denied(RATE_LIMIT_MESSAGES.signUp, identity.retryAfterSeconds);

  return { ok: true };
}

export async function consumePortalIpAttempt(headers: Headers | null): Promise<RateLimitGuard> {
  const store = getRateLimitStore();
  const ipKey = rateLimitKey("portal", "ip", clientIpFromHeaders(headers));
  const result = await hitRateLimit(
    store,
    ipKey,
    RATE_LIMIT_POLICIES.portalIp.limit,
    RATE_LIMIT_POLICIES.portalIp.windowMs,
  );
  if (!result.allowed) return denied(RATE_LIMIT_MESSAGES.portal, result.retryAfterSeconds);
  return { ok: true };
}

export async function consumeMemberInviteAttempt(input: {
  organizationId: string;
  email: string;
  headers: Headers | null;
}): Promise<RateLimitGuard> {
  const store = getRateLimitStore();
  const email = normalizeEmailIdentifier(input.email);
  const orgKey = rateLimitKey("member-invite", "org", input.organizationId);
  const emailKey = rateLimitKey("member-invite", "id", `${input.organizationId}:${email}`);
  const ipKey = rateLimitKey("member-invite", "ip", clientIpFromHeaders(input.headers));

  const org = await hitRateLimit(
    store,
    orgKey,
    RATE_LIMIT_POLICIES.memberInviteOrg.limit,
    RATE_LIMIT_POLICIES.memberInviteOrg.windowMs,
  );
  if (!org.allowed) return denied(RATE_LIMIT_MESSAGES.memberInvite, org.retryAfterSeconds);

  const identity = await hitRateLimit(
    store,
    emailKey,
    RATE_LIMIT_POLICIES.memberInviteEmail.limit,
    RATE_LIMIT_POLICIES.memberInviteEmail.windowMs,
  );
  if (!identity.allowed) return denied(RATE_LIMIT_MESSAGES.memberInvite, identity.retryAfterSeconds);

  const ip = await hitRateLimit(
    store,
    ipKey,
    RATE_LIMIT_POLICIES.memberInviteIp.limit,
    RATE_LIMIT_POLICIES.memberInviteIp.windowMs,
  );
  if (!ip.allowed) return denied(RATE_LIMIT_MESSAGES.memberInvite, ip.retryAfterSeconds);

  return { ok: true };
}

export async function consumeMemberInviteAcceptAttempt(
  headers: Headers | null,
): Promise<RateLimitGuard> {
  const store = getRateLimitStore();
  const ipKey = rateLimitKey("member-invite-accept", "ip", clientIpFromHeaders(headers));
  const result = await hitRateLimit(
    store,
    ipKey,
    RATE_LIMIT_POLICIES.memberInviteAcceptIp.limit,
    RATE_LIMIT_POLICIES.memberInviteAcceptIp.windowMs,
  );
  if (!result.allowed) {
    return denied(RATE_LIMIT_MESSAGES.memberInviteAccept, result.retryAfterSeconds);
  }
  return { ok: true };
}

export async function consumeTeamManageAttempt(input: {
  organizationId: string;
  headers: Headers | null;
}): Promise<RateLimitGuard> {
  const store = getRateLimitStore();
  const orgKey = rateLimitKey("team-manage", "org", input.organizationId);
  const ipKey = rateLimitKey("team-manage", "ip", clientIpFromHeaders(input.headers));

  const org = await hitRateLimit(
    store,
    orgKey,
    RATE_LIMIT_POLICIES.memberInviteCancelOrg.limit,
    RATE_LIMIT_POLICIES.memberInviteCancelOrg.windowMs,
  );
  if (!org.allowed) return denied(RATE_LIMIT_MESSAGES.teamManage, org.retryAfterSeconds);

  const ip = await hitRateLimit(
    store,
    ipKey,
    RATE_LIMIT_POLICIES.teamManageIp.limit,
    RATE_LIMIT_POLICIES.teamManageIp.windowMs,
  );
  if (!ip.allowed) return denied(RATE_LIMIT_MESSAGES.teamManage, ip.retryAfterSeconds);

  return { ok: true };
}
