import type { PrismaClient } from "@prisma/client";
import { scheduleNotificationProcessing } from "@/features/notifications/schedule";
import { appOrigin } from "@/server/app-origin";
import { getEmailProvider } from "@/server/email";
import { log } from "@/server/log";

/**
 * Client portal email carries the review URL in EmailMessage only — never in
 * NotificationJob payload JSON (tokens must not sit in job payloads).
 */
export async function notifySigningInvitationSent(
  db: PrismaClient,
  input: {
    organizationId: string;
    contractId: string;
    requestId: string;
    title: string;
    organizationName: string;
    signerName: string;
    signerEmail: string;
    reviewPath: string;
  },
) {
  let jobId: string;
  try {
    const job = await db.notificationJob.create({
      data: {
        organizationId: input.organizationId,
        kind: "signing_request.sent",
        idempotencyKey: `signing_request.sent:${input.requestId}`,
        entityType: "contract",
        entityId: input.contractId,
        payloadJson: JSON.stringify({
          title: input.title,
          organizationName: input.organizationName,
          href: `/contracts/${input.contractId}`,
        }),
        status: "PENDING",
        maxAttempts: 8,
        runAfter: new Date(),
      },
    });
    jobId = job.id;
  } catch (error) {
    if (isUniqueViolation(error)) return;
    log.error("signing invitation job enqueue failed", {
      message: error instanceof Error ? error.message.slice(0, 120) : "unknown",
    });
    return;
  }

  const reviewUrl = `${appOrigin()}${input.reviewPath}`;
  const textBody = [
    `${input.organizationName} sent you ${input.title} to review and sign.`,
    "",
    `Open the client portal: ${reviewUrl}`,
    "",
    "This link is private. If you did not expect this email, you can ignore it.",
  ].join("\n");

  try {
    await db.emailMessage.create({
      data: {
        organizationId: input.organizationId,
        jobId,
        idempotencyKey: `${jobId}:PORTAL:${input.signerEmail.trim().toLowerCase()}`,
        toEmail: input.signerEmail.trim().toLowerCase(),
        toName: input.signerName,
        recipientKind: "PORTAL",
        recipientUserId: null,
        subject: `Review and sign: ${input.title}`,
        textBody,
        status: "PENDING",
        provider: getEmailProvider().name,
      },
    });
  } catch (error) {
    if (!isUniqueViolation(error)) {
      log.error("signing invitation email enqueue failed", {
        message: error instanceof Error ? error.message.slice(0, 120) : "unknown",
      });
    }
  }

  scheduleNotificationProcessing();
}

function isUniqueViolation(error: unknown) {
  return Boolean(error && typeof error === "object" && "code" in error && error.code === "P2002");
}
