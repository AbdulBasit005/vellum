import type { PrismaClient } from "@prisma/client";
import { hashRecoveryCode } from "@/server/admin/crypto";
import {
  ADMIN_LOCKOUT_MS,
  ADMIN_MAX_FAILED_ATTEMPTS,
} from "@/server/admin/constants";
import { verifyAdminPassword } from "@/server/admin/password";
import { verifyTotpCode } from "@/server/admin/totp";
import { createAdminSession } from "@/server/admin/session";
import { writeAdminAuditLog } from "@/server/admin/audit";

export type AdminLoginResult =
  | { ok: true; rawToken: string; adminId: string; email: string }
  | { ok: false; reason: "invalid" | "locked" | "rate_limited"; retryAfterSeconds?: number };

function parseRecoveryHashes(json: string): string[] {
  try {
    const parsed: unknown = JSON.parse(json);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item): item is string => typeof item === "string");
  } catch {
    return [];
  }
}

export async function authenticatePlatformAdmin(
  client: PrismaClient,
  input: {
    email: string;
    password: string;
    totpCode: string;
    ip?: string | null;
    userAgent?: string | null;
  },
): Promise<AdminLoginResult> {
  const email = input.email.trim().toLowerCase();
  const admin = await client.platformAdmin.findUnique({ where: { email } });

  // Constant-ish failure path when missing.
  if (!admin) {
    await verifyAdminPassword(
      "$argon2id$v=19$m=19456,t=2,p=1$AAAAAAAAAAAAAAAAAAAAAA$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA",
      input.password,
    ).catch(() => false);
    return { ok: false, reason: "invalid" };
  }

  const now = Date.now();
  if (admin.lockedUntil && admin.lockedUntil.getTime() > now) {
    return { ok: false, reason: "locked" };
  }

  const passwordOk = await verifyAdminPassword(admin.passwordHash, input.password);
  if (!passwordOk) {
    await registerFailedAttempt(client, admin.id, admin.failedAttempts);
    return { ok: false, reason: "invalid" };
  }

  const totpOk = verifyTotpCode(admin.totpSecretEncrypted, input.totpCode);
  let recoveryOk = false;
  if (!totpOk) {
    const codeHash = hashRecoveryCode(input.totpCode);
    const hashes = parseRecoveryHashes(admin.recoveryCodesJson);
    if (hashes.includes(codeHash)) {
      recoveryOk = true;
      const remaining = hashes.filter((hash) => hash !== codeHash);
      await client.platformAdmin.update({
        where: { id: admin.id },
        data: { recoveryCodesJson: JSON.stringify(remaining) },
      });
    }
  }

  if (!totpOk && !recoveryOk) {
    await registerFailedAttempt(client, admin.id, admin.failedAttempts);
    return { ok: false, reason: "invalid" };
  }

  await client.platformAdmin.update({
    where: { id: admin.id },
    data: { failedAttempts: 0, lockedUntil: null, lastLoginAt: new Date() },
  });

  const { rawToken } = await createAdminSession(client, {
    adminId: admin.id,
    ip: input.ip,
    userAgent: input.userAgent,
    stepUp: true,
  });

  await writeAdminAuditLog(
    {
      actorAdminId: admin.id,
      action: "admin.session.created",
      targetType: "platform_admin",
      targetId: admin.id,
      after: { email: admin.email },
      ip: input.ip,
      userAgent: input.userAgent,
    },
    client,
  );

  return { ok: true, rawToken, adminId: admin.id, email: admin.email };
}

async function registerFailedAttempt(client: PrismaClient, adminId: string, current: number) {
  const next = current + 1;
  const lockedUntil =
    next >= ADMIN_MAX_FAILED_ATTEMPTS ? new Date(Date.now() + ADMIN_LOCKOUT_MS) : null;
  await client.platformAdmin.update({
    where: { id: adminId },
    data: {
      failedAttempts: next >= ADMIN_MAX_FAILED_ATTEMPTS ? 0 : next,
      lockedUntil,
    },
  });
}
