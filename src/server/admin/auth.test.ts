import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { PrismaClient } from "@prisma/client";
import { Secret, TOTP } from "otpauth";
import { authenticatePlatformAdmin } from "@/server/admin/auth";
import { ADMIN_MAX_FAILED_ATTEMPTS } from "@/server/admin/constants";
import { hashRecoveryCode, newRecoveryCodes } from "@/server/admin/crypto";
import { hashAdminPassword } from "@/server/admin/password";
import { generateTotpSecret } from "@/server/admin/totp";
import { sealSessionToken } from "@/server/admin/session";
import { createTestDb, resetDb } from "@/test/client-harness";

let db: PrismaClient;

beforeAll(async () => {
  db = await createTestDb();
}, 30_000);

afterAll(async () => {
  await db?.$disconnect();
});

beforeEach(async () => {
  await resetDb(db);
});

async function seedAdmin(overrides?: {
  failedAttempts?: number;
  lockedUntil?: Date | null;
  recoveryCodes?: string[];
}) {
  const { secretBase32, encrypted } = generateTotpSecret();
  const recoveryCodes = overrides?.recoveryCodes ?? newRecoveryCodes(3);
  const admin = await db.platformAdmin.create({
    data: {
      email: "owner@vellum.test",
      passwordHash: await hashAdminPassword("correct-horse-battery"),
      totpSecretEncrypted: encrypted,
      recoveryCodesJson: JSON.stringify(recoveryCodes.map((code) => hashRecoveryCode(code))),
      failedAttempts: overrides?.failedAttempts ?? 0,
      lockedUntil: overrides?.lockedUntil ?? null,
    },
  });
  return { admin, secretBase32, recoveryCodes };
}

function totpNow(secretBase32: string) {
  const totp = new TOTP({
    issuer: "Vellum Admin",
    algorithm: "SHA1",
    digits: 6,
    period: 30,
    secret: Secret.fromBase32(secretBase32),
  });
  return totp.generate();
}

describe("authenticatePlatformAdmin", () => {
  it("rejects unknown email without creating a session", async () => {
    const result = await authenticatePlatformAdmin(db, {
      email: "missing@vellum.test",
      password: "anything-long",
      totpCode: "123456",
    });
    expect(result.ok).toBe(false);
    expect(await db.platformAdminSession.count()).toBe(0);
  });

  it("rejects wrong password and locks after repeated failures", async () => {
    const { admin, secretBase32 } = await seedAdmin();
    for (let i = 0; i < ADMIN_MAX_FAILED_ATTEMPTS; i += 1) {
      const result = await authenticatePlatformAdmin(db, {
        email: admin.email,
        password: "wrong-password-xx",
        totpCode: totpNow(secretBase32),
      });
      expect(result.ok).toBe(false);
      if (result.ok === false) expect(result.reason).toBe("invalid");
    }
    const locked = await db.platformAdmin.findUniqueOrThrow({ where: { id: admin.id } });
    expect(locked.lockedUntil).not.toBeNull();

    const whileLocked = await authenticatePlatformAdmin(db, {
      email: admin.email,
      password: "correct-horse-battery",
      totpCode: totpNow(secretBase32),
    });
    expect(whileLocked.ok).toBe(false);
    if (whileLocked.ok === false) expect(whileLocked.reason).toBe("locked");
  });

  it("rejects password without valid TOTP", async () => {
    const { admin } = await seedAdmin();
    const result = await authenticatePlatformAdmin(db, {
      email: admin.email,
      password: "correct-horse-battery",
      totpCode: "000000",
    });
    expect(result.ok).toBe(false);
    expect(await db.platformAdminSession.count()).toBe(0);
  });

  it("creates a session when password and TOTP match", async () => {
    const { admin, secretBase32 } = await seedAdmin();
    const result = await authenticatePlatformAdmin(db, {
      email: admin.email,
      password: "correct-horse-battery",
      totpCode: totpNow(secretBase32),
      ip: "127.0.0.1",
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const sessions = await db.platformAdminSession.findMany({ where: { adminId: admin.id } });
    expect(sessions).toHaveLength(1);
    expect(sessions[0]?.tokenHash).toBe(sealSessionToken(result.rawToken));
    const audit = await db.adminAuditLog.findFirst({
      where: { action: "admin.session.created", actorAdminId: admin.id },
    });
    expect(audit).not.toBeNull();
  });

  it("accepts a recovery code once", async () => {
    const recoveryCodes = ["AAAA1111BB", "CCCC2222DD"];
    const { admin } = await seedAdmin({ recoveryCodes });
    const first = await authenticatePlatformAdmin(db, {
      email: admin.email,
      password: "correct-horse-battery",
      totpCode: recoveryCodes[0]!,
    });
    expect(first.ok).toBe(true);

    const second = await authenticatePlatformAdmin(db, {
      email: admin.email,
      password: "correct-horse-battery",
      totpCode: recoveryCodes[0]!,
    });
    expect(second.ok).toBe(false);
  });
});
