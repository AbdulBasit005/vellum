import type { PrismaClient } from "@prisma/client";
import { writeAdminAuditLog } from "@/server/admin/audit";
import { hasFreshStepUp, type PlatformAdminContext } from "@/server/admin/session";

export type PromoUpsertInput = {
  code: string;
  type: "PERCENT" | "FIXED";
  value: number;
  currency?: string | null;
  expiresAt?: Date | null;
  maxRedemptions?: number | null;
  planKeys?: string[] | null;
  discountDuration: "ONCE" | "REPEATING" | "FOREVER";
  repeatingMonths?: number | null;
  active?: boolean;
};

function normalizeCode(code: string) {
  return code.trim().toUpperCase();
}

export async function createPromoCode(
  client: PrismaClient,
  admin: PlatformAdminContext,
  input: PromoUpsertInput,
  meta?: { ip?: string | null; userAgent?: string | null },
) {
  const code = normalizeCode(input.code);
  if (!code) throw new Error("Code is required.");
  if (input.type === "PERCENT" && (input.value < 1 || input.value > 100)) {
    throw new Error("Percent must be between 1 and 100.");
  }
  if (input.type === "FIXED" && (!input.currency || input.value < 1)) {
    throw new Error("Fixed promos need a currency and positive value.");
  }

  const created = await client.promoCode.create({
    data: {
      code,
      type: input.type,
      value: input.value,
      currency: input.type === "FIXED" ? input.currency! : null,
      expiresAt: input.expiresAt ?? null,
      maxRedemptions: input.maxRedemptions ?? null,
      planKeysJson: input.planKeys ? JSON.stringify(input.planKeys) : null,
      discountDuration: input.discountDuration,
      repeatingMonths: input.discountDuration === "REPEATING" ? input.repeatingMonths ?? 1 : null,
      active: input.active ?? true,
    },
  });

  await writeAdminAuditLog({
    actorAdminId: admin.adminId,
    action: "promo.created",
    targetType: "promo_code",
    targetId: created.id,
    after: { code: created.code, type: created.type, value: created.value },
    ip: meta?.ip,
    userAgent: meta?.userAgent,
  });

  return created;
}

export async function updatePromoCode(
  client: PrismaClient,
  admin: PlatformAdminContext,
  promoId: string,
  input: Partial<PromoUpsertInput> & { active?: boolean },
  meta?: { ip?: string | null; userAgent?: string | null },
) {
  const existing = await client.promoCode.findUnique({ where: { id: promoId } });
  if (!existing || existing.deletedAt) throw new Error("Promo not found.");

  const immutable = existing.redeemedCount > 0;
  if (immutable) {
    if (input.type != null && input.type !== existing.type) {
      throw new Error("Type is immutable after redemption. Create a new code.");
    }
    if (input.value != null && input.value !== existing.value) {
      throw new Error("Value is immutable after redemption. Create a new code.");
    }
    if (input.currency != null && input.currency !== existing.currency) {
      throw new Error("Currency is immutable after redemption. Create a new code.");
    }
  }

  const updated = await client.promoCode.update({
    where: { id: promoId },
    data: {
      active: input.active ?? undefined,
      expiresAt: input.expiresAt === undefined ? undefined : input.expiresAt,
      maxRedemptions: input.maxRedemptions === undefined ? undefined : input.maxRedemptions,
      planKeysJson:
        input.planKeys === undefined
          ? undefined
          : input.planKeys
            ? JSON.stringify(input.planKeys)
            : null,
      discountDuration: input.discountDuration,
      repeatingMonths:
        input.discountDuration === "REPEATING"
          ? input.repeatingMonths ?? existing.repeatingMonths
          : input.discountDuration
            ? null
            : undefined,
      type: immutable ? undefined : input.type,
      value: immutable ? undefined : input.value,
      currency: immutable ? undefined : input.type === "FIXED" ? input.currency : input.currency === null ? null : undefined,
    },
  });

  await writeAdminAuditLog({
    actorAdminId: admin.adminId,
    action: "promo.updated",
    targetType: "promo_code",
    targetId: updated.id,
    before: { active: existing.active, redeemedCount: existing.redeemedCount },
    after: { active: updated.active },
    ip: meta?.ip,
    userAgent: meta?.userAgent,
  });

  return updated;
}

export async function deletePromoCode(
  client: PrismaClient,
  admin: PlatformAdminContext,
  promoId: string,
  meta?: { ip?: string | null; userAgent?: string | null; reason?: string },
) {
  const existing = await client.promoCode.findUnique({ where: { id: promoId } });
  if (!existing || existing.deletedAt) throw new Error("Promo not found.");

  if (existing.redeemedCount > 0) {
    if (!hasFreshStepUp(admin)) {
      throw new Error("Step-up authentication required to archive a used promo.");
    }
    const archived = await client.promoCode.update({
      where: { id: promoId },
      data: { deletedAt: new Date(), active: false },
    });
    await writeAdminAuditLog({
      actorAdminId: admin.adminId,
      action: "promo.archived",
      targetType: "promo_code",
      targetId: archived.id,
      reason: meta?.reason ?? "Archived after redemptions",
      ip: meta?.ip,
      userAgent: meta?.userAgent,
    });
    return archived;
  }

  await client.promoCode.delete({ where: { id: promoId } });
  await writeAdminAuditLog({
    actorAdminId: admin.adminId,
    action: "promo.deleted",
    targetType: "promo_code",
    targetId: promoId,
    reason: meta?.reason ?? "Hard deleted with zero redemptions",
    ip: meta?.ip,
    userAgent: meta?.userAgent,
  });
  return null;
}
