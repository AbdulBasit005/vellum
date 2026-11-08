import type { PrismaClient } from "@prisma/client";
import { notificationCopy } from "@/features/notifications/copy";
import { isNotificationKind, NOTIFICATION_JOB_BATCH_SIZE, type NotificationKind } from "@/features/notifications/kinds";
import { sanitizeNotificationPayload, type NotificationPayload } from "@/features/notifications/payload";
import { memberRecipientsForKind } from "@/features/notifications/recipients";
import { getEmailProvider, type EmailProvider } from "@/server/email";

type StoredPayload = NotificationPayload & {
  portalEmail?: string;
  portalName?: string;
};

type ClaimedJob = {
  id: string;
  organizationId: string;
  kind: string;
  entityType: string;
  entityId: string;
  payloadJson: string;
  attemptCount: number;
  maxAttempts: number;
};

export type ProcessJobsOptions = {
  now?: Date;
  limit?: number;
  provider?: EmailProvider;
};

const STALE_PROCESSING_MS = 45_000;

export async function processPendingJobs(db: PrismaClient, options: ProcessJobsOptions = {}) {
  const now = options.now ?? new Date();
  const limit = options.limit ?? (process.env.VERCEL ? 1 : NOTIFICATION_JOB_BATCH_SIZE);
  const provider = options.provider ?? getEmailProvider();
  const jobs = await claimJobs(db, now, limit);
  let processed = 0;
  for (const job of jobs) {
    await processJob(db, job, provider, now);
    processed += 1;
  }
  return { processed };
}

async function claimJobs(db: PrismaClient, now: Date, limit: number) {
  const staleBefore = new Date(now.getTime() - STALE_PROCESSING_MS);
  return db.$queryRaw<ClaimedJob[]>`
    WITH picked AS (
      SELECT id
      FROM "NotificationJob"
      WHERE "runAfter" <= ${now}
        AND "attemptCount" < "maxAttempts"
        AND (
          status = 'PENDING'
          OR (status = 'PROCESSING' AND "updatedAt" <= ${staleBefore})
        )
      ORDER BY "runAfter" ASC
      LIMIT ${limit}
      FOR UPDATE SKIP LOCKED
    )
    UPDATE "NotificationJob" AS job
    SET
      status = 'PROCESSING',
      "attemptCount" = job."attemptCount" + 1,
      "updatedAt" = ${now}
    FROM picked
    WHERE job.id = picked.id
    RETURNING
      job.id,
      job."organizationId",
      job.kind,
      job."entityType",
      job."entityId",
      job."payloadJson",
      job."attemptCount",
      job."maxAttempts"
  `;
}

async function processJob(db: PrismaClient, job: ClaimedJob, provider: EmailProvider, now: Date) {
  if (!isNotificationKind(job.kind)) {
    await db.notificationJob.update({
      where: { id: job.id },
      data: { status: "FAILED", lastError: "Unknown notification kind.", processedAt: now },
    });
    return;
  }

  const stored = parseStoredPayload(job.payloadJson);
  const payload = sanitizeNotificationPayload(stored);
  const copy = notificationCopy(job.kind, payload);

  try {
    await fanOut(db, job, job.kind, payload, stored, copy, provider.name);

    const pendingEmails = await db.emailMessage.findMany({
      where: { jobId: job.id, status: { not: "SENT" } },
    });

    let sendFailed = false;
    let lastError: string | null = null;
    for (const email of pendingEmails) {
      try {
        const result = await provider.send({
          to: email.toEmail,
          toName: email.toName,
          subject: email.subject,
          text: email.textBody,
        });
        await db.emailMessage.update({
          where: { id: email.id },
          data: {
            status: "SENT",
            provider: provider.name,
            providerMessageId: result.id,
            attemptCount: { increment: 1 },
            lastError: null,
            sentAt: now,
          },
        });
      } catch (error) {
        sendFailed = true;
        lastError = error instanceof Error ? error.message.slice(0, 400) : "Email provider unavailable.";
        await db.emailMessage.update({
          where: { id: email.id },
          data: {
            status: "FAILED",
            provider: provider.name,
            attemptCount: { increment: 1 },
            lastError,
          },
        });
      }
    }

    if (sendFailed) {
      const exhausted = job.attemptCount >= job.maxAttempts;
      await db.notificationJob.update({
        where: { id: job.id },
        data: {
          status: exhausted ? "FAILED" : "PENDING",
          lastError,
          runAfter: exhausted ? now : new Date(now.getTime() + backoffMs(job.attemptCount)),
          processedAt: exhausted ? now : null,
        },
      });
      return;
    }

    await db.notificationJob.update({
      where: { id: job.id },
      data: { status: "COMPLETED", lastError: null, processedAt: now },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message.slice(0, 400) : "Notification processing failed.";
    const exhausted = job.attemptCount >= job.maxAttempts;
    await db.notificationJob.update({
      where: { id: job.id },
      data: {
        status: exhausted ? "FAILED" : "PENDING",
        lastError: message,
        runAfter: exhausted ? now : new Date(now.getTime() + backoffMs(job.attemptCount)),
        processedAt: exhausted ? now : null,
      },
    });
  }
}

async function fanOut(
  db: PrismaClient,
  job: ClaimedJob,
  kind: NotificationKind,
  payload: NotificationPayload,
  stored: StoredPayload,
  copy: ReturnType<typeof notificationCopy>,
  providerName: string,
) {
  const members = await memberRecipientsForKind(db, {
    organizationId: job.organizationId,
    kind,
  });

  for (const member of members) {
    if (member.inApp) {
      try {
        await db.notification.create({
          data: {
            organizationId: job.organizationId,
            userId: member.userId,
            jobId: job.id,
            kind,
            title: copy.title,
            body: copy.body,
            href: payload.href ?? null,
            entityType: job.entityType,
            entityId: job.entityId,
            dedupeKey: job.id,
          },
        });
      } catch (error) {
        if (!isUniqueViolation(error)) throw error;
      }
    }

    if (member.emailEnabled && member.email) {
      await upsertEmail(db, {
        organizationId: job.organizationId,
        jobId: job.id,
        idempotencyKey: `${job.id}:MEMBER:${member.userId}`,
        toEmail: member.email,
        toName: member.name,
        recipientKind: "MEMBER",
        recipientUserId: member.userId,
        subject: copy.subject,
        textBody: copy.text,
        provider: providerName,
      });
    }
  }

  const portalEmail = stored.portalEmail?.trim().toLowerCase();
  if (portalEmail && shouldEmailPortal(kind)) {
    const portalCopy = notificationCopy(kind, payload, "portal");
    await upsertEmail(db, {
      organizationId: job.organizationId,
      jobId: job.id,
      idempotencyKey: `${job.id}:PORTAL:${portalEmail}`,
      toEmail: portalEmail,
      toName: stored.portalName ?? null,
      recipientKind: "PORTAL",
      recipientUserId: null,
      subject: portalCopy.subject,
      textBody: portalCopy.text,
      provider: providerName,
    });
  }
}

async function upsertEmail(
  db: PrismaClient,
  data: {
    organizationId: string;
    jobId: string;
    idempotencyKey: string;
    toEmail: string;
    toName: string | null;
    recipientKind: string;
    recipientUserId: string | null;
    subject: string;
    textBody: string;
    provider: string;
  },
) {
  try {
    await db.emailMessage.create({ data: { ...data, status: "PENDING" } });
  } catch (error) {
    if (!isUniqueViolation(error)) throw error;
  }
}

function shouldEmailPortal(kind: NotificationKind) {
  return (
    kind === "contract.issued" ||
    kind === "contract.signed" ||
    kind === "invoice.issued" ||
    kind === "invoice.overdue" ||
    kind === "payment.recorded" ||
    kind === "signing_request.expiring" ||
    kind === "contract.expiring"
  );
}

function parseStoredPayload(raw: string): StoredPayload {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    const record = parsed as Record<string, unknown>;
    const payload = sanitizeNotificationPayload(record);
    return {
      ...payload,
      portalEmail: typeof record.portalEmail === "string" ? record.portalEmail : undefined,
      portalName: typeof record.portalName === "string" ? record.portalName : undefined,
    };
  } catch {
    return {};
  }
}

function backoffMs(attemptCount: number) {
  const seconds = Math.min(30 * 2 ** Math.max(0, attemptCount - 1), 3600);
  return seconds * 1000;
}

function isUniqueViolation(error: unknown) {
  return Boolean(error && typeof error === "object" && "code" in error && error.code === "P2002");
}
