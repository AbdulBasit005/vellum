import type { PrismaClient } from "@prisma/client";
import {
  cancelInvitation,
  changeMemberRole,
  createInvitation,
  listMembers,
  listPendingInvitations,
  resendInvitation,
  revokeMember,
  acceptInvitation,
  previewInvitation,
} from "@/features/members/service";
import {
  changeMemberRoleSchema,
  inviteMemberSchema,
} from "@/features/members/schema";
import { canManageMembers } from "@/features/members/rules";
import {
  notifyMemberInvited,
  notifyMemberInviteResent,
  notifyMemberJoined,
  notifyMemberRoleChanged,
  notifyMemberRevoked,
} from "@/features/members/events";
import {
  authorizeApiRequest,
  resolveLiveApiSession,
  type ApiAuthIdentity,
} from "@/server/api-auth";
import { ConflictError, NotFoundError } from "@/server/errors";
import { emailDeliversToInbox } from "@/server/email";
import {
  consumeMemberInviteAcceptAttempt,
  consumeMemberInviteAttempt,
  consumeTeamManageAttempt,
} from "@/server/rate-limit";

export type AccessSession = ApiAuthIdentity;

function publicError(message: string) {
  return { error: message };
}

function inviteeDeliveryMessage(email: string, resent = false) {
  if (emailDeliversToInbox()) {
    return resent
      ? `Invitation resent to ${email}.`
      : `Invitation emailed to ${email}. They must sign in with that address.`;
  }
  return resent
    ? `Invitation updated for ${email}. This environment does not deliver mail to inboxes.`
    : `Invitation created for ${email}. This environment does not deliver mail to inboxes.`;
}

function mapError(error: unknown) {
  if (error instanceof NotFoundError) {
    return { status: 404 as const, body: publicError(error.message) };
  }
  if (error instanceof ConflictError) {
    return { status: 409 as const, body: publicError(error.message) };
  }
  return {
    status: 500 as const,
    body: publicError("Unable to update the team right now. Please try again."),
  };
}

/** Any active member may view the directory. */
export async function handleListMembers(
  db: PrismaClient,
  session: AccessSession | null,
  query: { q?: string; page?: number },
) {
  const authz = await resolveLiveApiSession(db, session);
  if (!authz.ok) return authz.response;

  const result = await listMembers(db, {
    organizationId: authz.organizationId,
    q: query.q,
    page: query.page,
  });

  return {
    status: 200,
    body: {
      items: result.items.map((item) => ({
        ...item,
        createdAt: item.createdAt.toISOString(),
      })),
      total: result.total,
      page: result.page,
      pageCount: result.pageCount,
      canManage: canManageMembers(authz.role),
    },
  };
}

export async function handleListInvitations(db: PrismaClient, session: AccessSession | null) {
  const authz = await authorizeApiRequest(db, session, "members:manage");
  if (!authz.ok) return authz.response;

  const items = await listPendingInvitations(db, { organizationId: authz.organizationId });
  return {
    status: 200,
    body: {
      items: items.map((item) => ({
        ...item,
        expiresAt: item.expiresAt.toISOString(),
        lastSentAt: item.lastSentAt.toISOString(),
        createdAt: item.createdAt.toISOString(),
      })),
    },
  };
}

export async function handleCreateInvitation(
  db: PrismaClient,
  session: AccessSession | null,
  raw: Record<string, unknown>,
  headers: Headers | null = null,
) {
  const authz = await authorizeApiRequest(db, session, "members:manage");
  if (!authz.ok) return authz.response;

  const parsed = inviteMemberSchema.safeParse(raw);
  if (!parsed.success) {
    return { status: 400, body: publicError("Check the invitation details and try again.") };
  }

  const throttled = await consumeMemberInviteAttempt({
    organizationId: authz.organizationId,
    email: parsed.data.email,
    headers,
  });
  if (!throttled.ok) {
    return { status: 429, body: publicError(throttled.message) };
  }

  try {
    const created = await createInvitation(db, {
      organizationId: authz.organizationId,
      actorUserId: authz.userId,
      actorRole: authz.role,
      data: {
        email: parsed.data.email,
        role: parsed.data.role,
      },
    });

    await notifyMemberInvited(db, {
      organizationId: authz.organizationId,
      invitationId: created.invitation.id,
      email: created.invitation.email,
      role: parsed.data.role,
      organizationName: authz.organizationName,
      acceptPath: created.acceptPath,
    });

    return {
      status: 201,
      body: {
        message: inviteeDeliveryMessage(created.invitation.email),
        invitation: {
          id: created.invitation.id,
          email: created.invitation.email,
          role: created.invitation.role,
          expiresAt: created.invitation.expiresAt.toISOString(),
        },
      },
    };
  } catch (error) {
    return mapError(error);
  }
}

export async function handleResendInvitation(
  db: PrismaClient,
  session: AccessSession | null,
  invitationId: string,
  headers: Headers | null = null,
) {
  const authz = await authorizeApiRequest(db, session, "members:manage");
  if (!authz.ok) return authz.response;

  try {
    const pending = await listPendingInvitations(db, { organizationId: authz.organizationId });
    const match = pending.find((item) => item.id === invitationId);
    if (match) {
      const throttled = await consumeMemberInviteAttempt({
        organizationId: authz.organizationId,
        email: match.email,
        headers,
      });
      if (!throttled.ok) {
        return { status: 429, body: publicError(throttled.message) };
      }
    }

    const resent = await resendInvitation(db, {
      organizationId: authz.organizationId,
      actorUserId: authz.userId,
      invitationId,
    });
    await notifyMemberInviteResent(db, {
      organizationId: authz.organizationId,
      invitationId: resent.invitation.id,
      email: resent.invitation.email,
      role: resent.invitation.role,
      organizationName: authz.organizationName,
      acceptPath: resent.acceptPath,
    });
    return { status: 200, body: { message: inviteeDeliveryMessage(resent.invitation.email, true) } };
  } catch (error) {
    return mapError(error);
  }
}

export async function handleCancelInvitation(
  db: PrismaClient,
  session: AccessSession | null,
  invitationId: string,
  requestHeaders: Headers | null = null,
) {
  const authz = await authorizeApiRequest(db, session, "members:manage");
  if (!authz.ok) return authz.response;

  const limited = await consumeTeamManageAttempt({
    organizationId: authz.organizationId,
    headers: requestHeaders,
  });
  if (!limited.ok) {
    return { status: 429 as const, body: publicError(limited.message) };
  }

  try {
    await cancelInvitation(db, {
      organizationId: authz.organizationId,
      actorUserId: authz.userId,
      invitationId,
    });
    return { status: 200, body: { message: "Invitation cancelled." } };
  } catch (error) {
    return mapError(error);
  }
}

export async function handleChangeMemberRole(
  db: PrismaClient,
  session: AccessSession | null,
  membershipId: string,
  raw: Record<string, unknown>,
  requestHeaders: Headers | null = null,
) {
  const authz = await authorizeApiRequest(db, session, "members:manage");
  if (!authz.ok) return authz.response;

  const limited = await consumeTeamManageAttempt({
    organizationId: authz.organizationId,
    headers: requestHeaders,
  });
  if (!limited.ok) {
    return { status: 429 as const, body: publicError(limited.message) };
  }

  const parsed = changeMemberRoleSchema.safeParse(raw);
  if (!parsed.success) {
    return { status: 400, body: publicError("Choose a valid role.") };
  }

  try {
    const changed = await changeMemberRole(db, {
      organizationId: authz.organizationId,
      actorUserId: authz.userId,
      actorRole: authz.role,
      membershipId,
      data: parsed.data,
    });
    if (!changed.unchanged) {
      await notifyMemberRoleChanged(db, {
        organizationId: authz.organizationId,
        membershipId: changed.membershipId,
        targetUserId: changed.userId,
        name: changed.name,
        fromRole: changed.fromRole,
        toRole: changed.toRole,
        organizationName: authz.organizationName,
      });
    }
    return {
      status: 200,
      body: {
        membership: {
          membershipId: changed.membershipId,
          userId: changed.userId,
          role: changed.toRole,
        },
      },
    };
  } catch (error) {
    return mapError(error);
  }
}

export async function handleRevokeMember(
  db: PrismaClient,
  session: AccessSession | null,
  membershipId: string,
  requestHeaders: Headers | null = null,
) {
  const authz = await authorizeApiRequest(db, session, "members:manage");
  if (!authz.ok) return authz.response;

  const limited = await consumeTeamManageAttempt({
    organizationId: authz.organizationId,
    headers: requestHeaders,
  });
  if (!limited.ok) {
    return { status: 429 as const, body: publicError(limited.message) };
  }

  try {
    const revoked = await revokeMember(db, {
      organizationId: authz.organizationId,
      actorUserId: authz.userId,
      actorRole: authz.role,
      membershipId,
    });
    await notifyMemberRevoked(db, {
      organizationId: authz.organizationId,
      membershipId: revoked.membershipId,
      targetUserId: revoked.userId,
      name: revoked.name,
      email: revoked.email,
      role: revoked.role,
      organizationName: authz.organizationName,
    });
    return { status: 200, body: { message: "Member removed." } };
  } catch (error) {
    return mapError(error);
  }
}

export async function handlePreviewInvitation(
  db: PrismaClient,
  rawToken: string,
  headers: Headers | null = null,
) {
  const throttled = await consumeMemberInviteAcceptAttempt(headers);
  if (!throttled.ok) {
    return { status: 429, body: publicError(throttled.message) };
  }

  const preview = await previewInvitation(db, rawToken);
  if (!preview) {
    return { status: 404, body: publicError("This invitation is no longer valid.") };
  }
  return {
    status: 200,
    body: {
      invitation: {
        organizationName: preview.organizationName,
        email: preview.email,
        role: preview.role,
        expiresAt: preview.expiresAt.toISOString(),
        status: preview.status,
      },
    },
  };
}

export async function handleAcceptInvitation(
  db: PrismaClient,
  session: AccessSession | null,
  rawToken: string,
  headers: Headers | null = null,
) {
  const throttled = await consumeMemberInviteAcceptAttempt(headers);
  if (!throttled.ok) {
    return { status: 429, body: publicError(throttled.message) };
  }

  if (!session?.userId || !session.userEmail) {
    return { status: 401, body: publicError("Sign in to accept this invitation.") };
  }

  try {
    const accepted = await acceptInvitation(db, {
      rawToken,
      userId: session.userId,
      userEmail: session.userEmail,
    });
    await notifyMemberJoined(db, {
      organizationId: accepted.organizationId,
      membershipId: accepted.membershipId,
      email: accepted.email,
      role: accepted.role,
      organizationName: accepted.organizationName,
    });
    return {
      status: 200,
      body: {
        organizationId: accepted.organizationId,
        organizationName: accepted.organizationName,
        role: accepted.role,
      },
    };
  } catch (error) {
    return mapError(error);
  }
}
