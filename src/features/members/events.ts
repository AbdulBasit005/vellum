import type { PrismaClient } from "@prisma/client";
import { dispatchNotification } from "@/features/notifications/enqueue";
import { processPendingJobs } from "@/features/notifications/process";
import { scheduleNotificationProcessing } from "@/features/notifications/schedule";
import { appOrigin } from "@/server/app-origin";
import { getEmailProvider } from "@/server/email";
import { log } from "@/server/log";

/**
 * Invitee email carries the accept URL in EmailMessage only — never in
 * NotificationJob payload JSON (tokens must not sit in job payloads).
 */
async function enqueueInviteeEmail(
  db: PrismaClient,
  input: {
    organizationId: string;
    invitationId: string;
    email: string;
    role: string;
    organizationName: string;
    acceptPath: string;
    resent?: boolean;
  },
) {
  const kind = input.resent ? "member.invite_resent" : "member.invited";
  const idempotencyKey = input.resent
    ? `member.invite_resent:${input.invitationId}:${input.acceptPath}`
    : `member.invited:${input.invitationId}`;

  const jobId = await ensureInviteJob(db, {
    organizationId: input.organizationId,
    kind,
    idempotencyKey,
    invitationId: input.invitationId,
    email: input.email,
    organizationName: input.organizationName,
  });
  if (!jobId) return;

  const acceptUrl = `${appOrigin()}${input.acceptPath}`;
  const subject = input.resent
    ? `Invitation reminder: join ${input.organizationName}`
    : `You're invited to join ${input.organizationName}`;
  const textBody = [
    `${input.organizationName} invited you to join as ${input.role.toLowerCase()}.`,
    "",
    `Accept the invitation: ${acceptUrl}`,
    "",
    "If you did not expect this email, you can ignore it.",
  ].join("\n");

  try {
    await db.emailMessage.create({
      data: {
        organizationId: input.organizationId,
        jobId,
        idempotencyKey: `${jobId}:INVITEE:${input.email}`,
        toEmail: input.email,
        toName: null,
        recipientKind: "INVITEE",
        recipientUserId: null,
        subject,
        textBody,
        status: "PENDING",
        provider: getEmailProvider().name,
      },
    });
  } catch (error) {
    if (!isUniqueViolation(error)) {
      log.error("member invite email enqueue failed", {
        message: error instanceof Error ? error.message.slice(0, 120) : "unknown",
      });
    }
  }

  await flushInviteOutbox(db);
}

async function ensureInviteJob(
  db: PrismaClient,
  input: {
    organizationId: string;
    kind: string;
    idempotencyKey: string;
    invitationId: string;
    email: string;
    organizationName: string;
  },
) {
  try {
    const job = await db.notificationJob.create({
      data: {
        organizationId: input.organizationId,
        kind: input.kind,
        idempotencyKey: input.idempotencyKey,
        entityType: "invitation",
        entityId: input.invitationId,
        payloadJson: JSON.stringify({
          name: input.email,
          organizationName: input.organizationName,
          href: "/settings/team",
        }),
        status: "PENDING",
        maxAttempts: 8,
        runAfter: new Date(),
      },
    });
    return job.id;
  } catch (error) {
    if (!isUniqueViolation(error)) {
      log.error("member invite job enqueue failed", {
        message: error instanceof Error ? error.message.slice(0, 120) : "unknown",
      });
      return null;
    }
  }

  const existing = await db.notificationJob.findUnique({
    where: { idempotencyKey: input.idempotencyKey },
    select: { id: true, status: true },
  });
  if (!existing) return null;
  if (existing.status === "COMPLETED" || existing.status === "FAILED") {
    await db.notificationJob.update({
      where: { id: existing.id },
      data: { status: "PENDING", runAfter: new Date(), processedAt: null, lastError: null },
    });
  }
  return existing.id;
}

async function flushInviteOutbox(db: PrismaClient) {
  if (process.env.VITEST) {
    scheduleNotificationProcessing();
    return;
  }
  try {
    await processPendingJobs(db);
  } catch (error) {
    log.error("member invite email send failed", {
      message: error instanceof Error ? error.message.slice(0, 120) : "unknown",
    });
    scheduleNotificationProcessing();
  }
}

export async function notifyMemberInvited(
  db: PrismaClient,
  input: {
    organizationId: string;
    invitationId: string;
    email: string;
    role: string;
    organizationName: string;
    acceptPath: string;
  },
) {
  await enqueueInviteeEmail(db, input);
}

export async function notifyMemberInviteResent(
  db: PrismaClient,
  input: {
    organizationId: string;
    invitationId: string;
    email: string;
    role: string;
    organizationName: string;
    acceptPath: string;
  },
) {
  await enqueueInviteeEmail(db, { ...input, resent: true });
}

export async function notifyMemberJoined(
  db: PrismaClient,
  input: {
    organizationId: string;
    membershipId: string;
    email: string;
    role: string;
    organizationName: string;
  },
) {
  await dispatchNotification(db, {
    organizationId: input.organizationId,
    kind: "member.joined",
    entityType: "membership",
    entityId: input.membershipId,
    idempotencyKey: `member.joined:${input.membershipId}`,
    payload: {
      name: input.email,
      organizationName: input.organizationName,
      href: "/settings/team",
    },
  });
}

export async function notifyMemberRoleChanged(
  db: PrismaClient,
  input: {
    organizationId: string;
    membershipId: string;
    targetUserId: string;
    name: string;
    fromRole: string;
    toRole: string;
    organizationName: string;
  },
) {
  try {
    await db.notification.create({
      data: {
        organizationId: input.organizationId,
        userId: input.targetUserId,
        kind: "member.role_changed",
        title: "Your role changed",
        body: `Your role is now ${input.toRole.toLowerCase()}.`,
        href: "/settings/team",
        entityType: "membership",
        entityId: input.membershipId,
        dedupeKey: `member.role_changed:target:${input.membershipId}:${input.toRole}`,
      },
    });
  } catch (error) {
    if (!isUniqueViolation(error)) {
      log.error("member role notification failed", {
        message: error instanceof Error ? error.message.slice(0, 120) : "unknown",
      });
    }
  }
}

export async function notifyMemberRevoked(
  db: PrismaClient,
  input: {
    organizationId: string;
    membershipId: string;
    targetUserId: string;
    name: string;
    email: string;
    role: string;
    organizationName: string;
  },
) {
  try {
    await db.notification.create({
      data: {
        organizationId: input.organizationId,
        userId: input.targetUserId,
        kind: "member.revoked",
        title: "Access removed",
        body: `Your access to ${input.organizationName} was removed.`,
        href: null,
        entityType: "membership",
        entityId: input.membershipId,
        dedupeKey: `member.revoked:target:${input.membershipId}`,
      },
    });
  } catch (error) {
    if (!isUniqueViolation(error)) {
      log.error("member revoke notification failed", {
        message: error instanceof Error ? error.message.slice(0, 120) : "unknown",
      });
    }
  }

  const provider = getEmailProvider();
  try {
    const job = await db.notificationJob.create({
      data: {
        organizationId: input.organizationId,
        kind: "member.revoked",
        idempotencyKey: `member.revoked.email:${input.membershipId}`,
        entityType: "membership",
        entityId: input.membershipId,
        payloadJson: JSON.stringify({
          name: input.name,
          organizationName: input.organizationName,
        }),
        status: "PENDING",
        maxAttempts: 8,
        runAfter: new Date(),
      },
    });
    await db.emailMessage.create({
      data: {
        organizationId: input.organizationId,
        jobId: job.id,
        idempotencyKey: `${job.id}:TARGET:${input.targetUserId}`,
        toEmail: input.email,
        toName: input.name,
        recipientKind: "MEMBER",
        recipientUserId: input.targetUserId,
        subject: `Access removed: ${input.organizationName}`,
        textBody: `Your access to ${input.organizationName} was removed.`,
        status: "PENDING",
        provider: provider.name,
      },
    });
    scheduleNotificationProcessing();
  } catch (error) {
    if (!isUniqueViolation(error)) {
      log.error("member revoke email failed", {
        message: error instanceof Error ? error.message.slice(0, 120) : "unknown",
      });
    }
  }
}

function isUniqueViolation(error: unknown) {
  return Boolean(error && typeof error === "object" && "code" in error && error.code === "P2002");
}
