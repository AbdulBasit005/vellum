"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { verifyAdminPassword } from "@/server/admin/password";
import { verifyTotpCode } from "@/server/admin/totp";
import { hashRecoveryCode } from "@/server/admin/crypto";
import {
  getPlatformAdmin,
  markStepUpVerified,
  requirePlatformAdmin,
} from "@/server/admin/session";
import { writeAdminAuditLog } from "@/server/admin/audit";
import { consumeAdminMfaAttempt } from "@/server/admin/rate-limit";
import { clientIpFromHeaders } from "@/server/rate-limit";

const schema = z.object({
  password: z.string().min(1).max(200),
  totpCode: z.string().trim().min(6).max(64),
});

/**
 * Refresh step-up window (password + TOTP) for destructive admin actions.
 */
export async function adminStepUpAction(formData: FormData): Promise<void> {
  const admin = await requirePlatformAdmin(db);
  const headerList = await headers();
  const ip = clientIpFromHeaders(headerList);

  const limited = await consumeAdminMfaAttempt({ ip });
  if (!limited.allowed) {
    throw new Error("Too many attempts. Try again shortly.");
  }

  const parsed = schema.safeParse({
    password: formData.get("password"),
    totpCode: formData.get("totpCode"),
  });
  if (!parsed.success) {
    throw new Error("Password and authenticator code are required.");
  }

  const row = await db.platformAdmin.findUnique({ where: { id: admin.adminId } });
  if (!row) throw new Error("Admin not found.");

  const passwordOk = await verifyAdminPassword(row.passwordHash, parsed.data.password);
  if (!passwordOk) throw new Error("Invalid password or authenticator code.");

  let totpOk = verifyTotpCode(row.totpSecretEncrypted, parsed.data.totpCode);
  if (!totpOk) {
    const codeHash = hashRecoveryCode(parsed.data.totpCode);
    let hashes: string[] = [];
    try {
      const parsedCodes: unknown = JSON.parse(row.recoveryCodesJson);
      if (Array.isArray(parsedCodes)) {
        hashes = parsedCodes.filter((item): item is string => typeof item === "string");
      }
    } catch {
      hashes = [];
    }
    if (hashes.includes(codeHash)) {
      totpOk = true;
      await db.platformAdmin.update({
        where: { id: row.id },
        data: { recoveryCodesJson: JSON.stringify(hashes.filter((hash) => hash !== codeHash)) },
      });
    }
  }
  if (!totpOk) throw new Error("Invalid password or authenticator code.");

  const session = await getPlatformAdmin(db);
  if (!session) throw new Error("Session expired. Sign in again.");
  await markStepUpVerified(db, session.sessionId);
  await writeAdminAuditLog({
    actorAdminId: admin.adminId,
    action: "admin.step_up.verified",
    targetType: "platform_admin_session",
    targetId: session.sessionId,
    ip,
    userAgent: headerList.get("user-agent"),
  });
  revalidatePath("/admin");
}
