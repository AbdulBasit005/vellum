import type { PrismaClient } from "@prisma/client";
import { NOTIFICATION_MAX_ATTEMPTS, type NotificationKind } from "@/features/notifications/kinds";
import { sanitizeNotificationPayload, type NotificationPayload } from "@/features/notifications/payload";
import { scheduleNotificationProcessing } from "@/features/notifications/schedule";
import { log } from "@/server/log";

export type EnqueueNotificationInput = {
  organizationId: string;
  kind: NotificationKind;
  entityType: string;
  entityId: string;
  idempotencyKey: string;
  payload: NotificationPayload;
  portal?: { email: string; name: string } | null;
};

export async function enqueueNotificationJob(db: PrismaClient, input: EnqueueNotificationInput) {
  const payload = {
    ...sanitizeNotificationPayload(input.payload),
    portalEmail: input.portal?.email?.trim().toLowerCase() || undefined,
    portalName: input.portal?.name?.trim() || undefined,
  };

  try {
    await db.notificationJob.create({
      data: {
        organizationId: input.organizationId,
        kind: input.kind,
        idempotencyKey: input.idempotencyKey,
        entityType: input.entityType,
        entityId: input.entityId,
        payloadJson: JSON.stringify(payload),
        status: "PENDING",
        maxAttempts: NOTIFICATION_MAX_ATTEMPTS,
        runAfter: new Date(),
      },
    });
  } catch (error) {
    if (isUniqueViolation(error)) return;
    throw error;
  }
}

export async function dispatchNotification(db: PrismaClient, input: EnqueueNotificationInput) {
  try {
    await enqueueNotificationJob(db, input);
    scheduleNotificationProcessing();
  } catch (error) {
    log.error("notification enqueue failed", {
      message: error instanceof Error ? error.message.slice(0, 120) : "unknown",
    });
  }
}

function isUniqueViolation(error: unknown) {
  return Boolean(error && typeof error === "object" && "code" in error && error.code === "P2002");
}
