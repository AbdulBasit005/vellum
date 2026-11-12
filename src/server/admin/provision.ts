import type { PrismaClient } from "@prisma/client";
import { hashRecoveryCode, newRecoveryCodes } from "@/server/admin/crypto";
import { hashAdminPassword } from "@/server/admin/password";
import { generateTotpSecret, totpUri } from "@/server/admin/totp";
import { writeAdminAuditLog } from "@/server/admin/audit";

export type ProvisionPlatformAdminResult = {
  adminId: string;
  email: string;
  totpUri: string;
  totpSecretBase32: string;
  recoveryCodes: string[];
};

/**
 * Create a platform admin. No public sign-up — owner CLI only.
 */
export async function provisionPlatformAdmin(
  client: PrismaClient,
  input: { email: string; password: string },
): Promise<ProvisionPlatformAdminResult> {
  const email = input.email.trim().toLowerCase();
  if (!email || !input.password || input.password.length < 12) {
    throw new Error("Email and a password of at least 12 characters are required.");
  }

  const existing = await client.platformAdmin.findUnique({ where: { email } });
  if (existing) {
    throw new Error(`Platform admin already exists for ${email}.`);
  }

  const passwordHash = await hashAdminPassword(input.password);
  const { secretBase32, encrypted } = generateTotpSecret();
  const recoveryCodes = newRecoveryCodes(10);
  const recoveryHashes = recoveryCodes.map((code) => hashRecoveryCode(code));

  const admin = await client.platformAdmin.create({
    data: {
      email,
      passwordHash,
      totpSecretEncrypted: encrypted,
      recoveryCodesJson: JSON.stringify(recoveryHashes),
    },
  });

  await writeAdminAuditLog(
    {
      actorAdminId: admin.id,
      action: "admin.account.created",
      targetType: "platform_admin",
      targetId: admin.id,
      after: { email },
    },
    client,
  );

  return {
    adminId: admin.id,
    email: admin.email,
    totpUri: totpUri(admin.email, secretBase32),
    totpSecretBase32: secretBase32,
    recoveryCodes,
  };
}
