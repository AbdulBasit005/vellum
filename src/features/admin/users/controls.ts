import type { PrismaClient } from "@prisma/client";
import { writeAdminAuditLog } from "@/server/admin/audit";
import { hasFreshStepUp, type PlatformAdminContext } from "@/server/admin/session";

async function requireStepUp(admin: PlatformAdminContext) {
  if (!hasFreshStepUp(admin)) {
    throw new Error("Step-up authentication required. Sign in again with your authenticator.");
  }
}

export async function setOrganizationAccessStatus(
  client: PrismaClient,
  input: {
    admin: PlatformAdminContext;
    organizationId: string;
    accessStatus: "FULL" | "RESTRICTED" | "SUSPENDED";
    reason: string;
    ip?: string | null;
    userAgent?: string | null;
  },
) {
  const reason = input.reason.trim();
  if (reason.length < 3) throw new Error("A reason is required.");
  if (input.accessStatus === "SUSPENDED") await requireStepUp(input.admin);

  return client.$transaction(async (tx) => {
    const before = await tx.organization.findUnique({
      where: { id: input.organizationId },
      select: { id: true, accessStatus: true, name: true },
    });
    if (!before) throw new Error("Organization not found.");

    const after = await tx.organization.update({
      where: { id: input.organizationId },
      data: { accessStatus: input.accessStatus },
      select: { id: true, accessStatus: true, name: true },
    });

    await writeAdminAuditLog(
      {
        actorAdminId: input.admin.adminId,
        action: "org.access_status.changed",
        targetType: "organization",
        targetId: after.id,
        reason,
        before: { accessStatus: before.accessStatus },
        after: { accessStatus: after.accessStatus },
        ip: input.ip,
        userAgent: input.userAgent,
      },
      tx,
    );

    return after;
  });
}

export async function setUserAccountStatus(
  client: PrismaClient,
  input: {
    admin: PlatformAdminContext;
    userId: string;
    accountStatus: "ACTIVE" | "SUSPENDED" | "DELETION_SCHEDULED";
    reason: string;
    ip?: string | null;
    userAgent?: string | null;
  },
) {
  const reason = input.reason.trim();
  if (reason.length < 3) throw new Error("A reason is required.");
  if (input.accountStatus !== "ACTIVE") await requireStepUp(input.admin);

  const graceDays = Number(process.env.USER_DELETION_GRACE_DAYS ?? "30");
  const deletionScheduledAt =
    input.accountStatus === "DELETION_SCHEDULED"
      ? new Date(Date.now() + graceDays * 24 * 60 * 60 * 1000)
      : null;

  return client.$transaction(async (tx) => {
    const before = await tx.user.findUnique({
      where: { id: input.userId },
      select: { id: true, email: true, accountStatus: true },
    });
    if (!before) throw new Error("User not found.");

    const after = await tx.user.update({
      where: { id: input.userId },
      data: {
        accountStatus: input.accountStatus,
        deletionScheduledAt,
      },
      select: { id: true, email: true, accountStatus: true, deletionScheduledAt: true },
    });

    await writeAdminAuditLog(
      {
        actorAdminId: input.admin.adminId,
        action: "user.account_status.changed",
        targetType: "user",
        targetId: after.id,
        reason,
        before: { accountStatus: before.accountStatus },
        after: {
          accountStatus: after.accountStatus,
          deletionScheduledAt: after.deletionScheduledAt?.toISOString() ?? null,
        },
        ip: input.ip,
        userAgent: input.userAgent,
      },
      tx,
    );

    return after;
  });
}
