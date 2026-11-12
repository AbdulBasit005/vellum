import type { Prisma, PrismaClient } from "@prisma/client";
import { db } from "@/lib/db";

export type AdminAuditInput = {
  actorAdminId?: string | null;
  action: string;
  targetType: string;
  targetId: string;
  reason?: string | null;
  before?: Record<string, unknown> | null;
  after?: Record<string, unknown> | null;
  ip?: string | null;
  userAgent?: string | null;
};

type AuditClient = PrismaClient | Prisma.TransactionClient;

/** Append-only. Never update or delete AdminAuditLog rows. */
export async function writeAdminAuditLog(input: AdminAuditInput, client: AuditClient = db) {
  await client.adminAuditLog.create({
    data: {
      actorAdminId: input.actorAdminId ?? null,
      action: input.action,
      targetType: input.targetType,
      targetId: input.targetId,
      reason: input.reason ?? null,
      beforeJson: input.before ? JSON.stringify(input.before) : null,
      afterJson: input.after ? JSON.stringify(input.after) : null,
      ip: input.ip ?? null,
      userAgent: input.userAgent ?? null,
    },
  });
}
