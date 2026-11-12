"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { ensureDefaultPlans } from "@/features/admin/billing/seed-plans";
import { assignSubscription } from "@/features/admin/billing/subscriptions";
import { createPromoCode, deletePromoCode, updatePromoCode } from "@/features/admin/promos/service";
import { setOrganizationAccessStatus, setUserAccountStatus } from "@/features/admin/users/controls";
import { captureDailyMetricSnapshot } from "@/features/admin/metrics/snapshot";
import { requirePlatformAdmin } from "@/server/admin/session";
import { clientIpFromHeaders } from "@/server/rate-limit";

function isRedirect(error: unknown) {
  return (
    typeof error === "object" &&
    error !== null &&
    "digest" in error &&
    typeof error.digest === "string" &&
    error.digest.startsWith("NEXT_REDIRECT")
  );
}

async function meta() {
  const headerList = await headers();
  return {
    ip: clientIpFromHeaders(headerList),
    userAgent: headerList.get("user-agent"),
  };
}

function fail(message: string): never {
  throw new Error(message);
}

const assignSchema = z.object({
  organizationId: z.string().min(1),
  planKey: z.string().min(1),
  interval: z.enum(["MONTHLY", "QUARTERLY", "YEARLY"]),
  status: z.enum(["TRIALING", "ACTIVE", "PAST_DUE", "PAUSED", "CANCELED"]).default("ACTIVE"),
  promoCode: z.string().trim().optional(),
  reason: z.string().trim().min(3, "Enter a reason."),
});

export async function assignSubscriptionAction(formData: FormData): Promise<void> {
  try {
    const admin = await requirePlatformAdmin(db);
    const parsed = assignSchema.safeParse({
      organizationId: formData.get("organizationId"),
      planKey: formData.get("planKey"),
      interval: formData.get("interval"),
      status: formData.get("status") || "ACTIVE",
      promoCode: formData.get("promoCode") || undefined,
      reason: formData.get("reason"),
    });
    if (!parsed.success) fail(parsed.error.issues[0]?.message ?? "Invalid input.");
    const m = await meta();
    await assignSubscription(db, {
      ...parsed.data,
      promoCode: parsed.data.promoCode || null,
      actorAdminId: admin.adminId,
      ...m,
    });
    revalidatePath("/admin/users");
    revalidatePath("/admin/plans");
  } catch (error) {
    if (isRedirect(error)) throw error;
    fail(error instanceof Error ? error.message : "Unable to assign subscription.");
  }
}

const orgStatusSchema = z.object({
  organizationId: z.string().min(1),
  accessStatus: z.enum(["FULL", "RESTRICTED", "SUSPENDED"]),
  reason: z.string().trim().min(3),
});

export async function setOrgAccessAction(formData: FormData): Promise<void> {
  try {
    const admin = await requirePlatformAdmin(db);
    const parsed = orgStatusSchema.safeParse({
      organizationId: formData.get("organizationId"),
      accessStatus: formData.get("accessStatus"),
      reason: formData.get("reason"),
    });
    if (!parsed.success) fail(parsed.error.issues[0]?.message ?? "Invalid input.");
    await setOrganizationAccessStatus(db, {
      admin,
      ...parsed.data,
      ...(await meta()),
    });
    revalidatePath("/admin/users");
  } catch (error) {
    if (isRedirect(error)) throw error;
    fail(error instanceof Error ? error.message : "Unable to update organization.");
  }
}

const userStatusSchema = z.object({
  userId: z.string().min(1),
  accountStatus: z.enum(["ACTIVE", "SUSPENDED", "DELETION_SCHEDULED"]),
  reason: z.string().trim().min(3),
});

export async function setUserStatusAction(formData: FormData): Promise<void> {
  try {
    const admin = await requirePlatformAdmin(db);
    const parsed = userStatusSchema.safeParse({
      userId: formData.get("userId"),
      accountStatus: formData.get("accountStatus"),
      reason: formData.get("reason"),
    });
    if (!parsed.success) fail(parsed.error.issues[0]?.message ?? "Invalid input.");
    await setUserAccountStatus(db, {
      admin,
      ...parsed.data,
      ...(await meta()),
    });
    revalidatePath("/admin/users");
  } catch (error) {
    if (isRedirect(error)) throw error;
    fail(error instanceof Error ? error.message : "Unable to update user.");
  }
}

const promoSchema = z.object({
  code: z.string().trim().min(2),
  type: z.enum(["PERCENT", "FIXED"]),
  value: z.coerce.number().int().positive(),
  currency: z.string().trim().optional(),
  discountDuration: z.enum(["ONCE", "REPEATING", "FOREVER"]),
  repeatingMonths: z.coerce.number().int().positive().optional(),
  maxRedemptions: z.coerce.number().int().positive().optional(),
  planKeys: z.string().optional(),
});

export async function createPromoAction(formData: FormData): Promise<void> {
  try {
    const admin = await requirePlatformAdmin(db);
    const parsed = promoSchema.safeParse({
      code: formData.get("code"),
      type: formData.get("type"),
      value: formData.get("value"),
      currency: formData.get("currency") || undefined,
      discountDuration: formData.get("discountDuration"),
      repeatingMonths: formData.get("repeatingMonths") || undefined,
      maxRedemptions: formData.get("maxRedemptions") || undefined,
      planKeys: formData.get("planKeys") || undefined,
    });
    if (!parsed.success) fail(parsed.error.issues[0]?.message ?? "Invalid input.");
    const planKeys = parsed.data.planKeys
      ? parsed.data.planKeys.split(",").map((part) => part.trim()).filter(Boolean)
      : null;
    await createPromoCode(
      db,
      admin,
      {
        ...parsed.data,
        currency: parsed.data.currency ?? null,
        planKeys,
      },
      await meta(),
    );
    revalidatePath("/admin/promos");
  } catch (error) {
    if (isRedirect(error)) throw error;
    fail(error instanceof Error ? error.message : "Unable to create promo.");
  }
}

export async function togglePromoAction(formData: FormData): Promise<void> {
  try {
    const admin = await requirePlatformAdmin(db);
    const id = String(formData.get("promoId") ?? "");
    const active = String(formData.get("active") ?? "") === "true";
    await updatePromoCode(db, admin, id, { active }, await meta());
    revalidatePath("/admin/promos");
  } catch (error) {
    if (isRedirect(error)) throw error;
    fail(error instanceof Error ? error.message : "Unable to update promo.");
  }
}

export async function deletePromoAction(formData: FormData): Promise<void> {
  try {
    const admin = await requirePlatformAdmin(db);
    const id = String(formData.get("promoId") ?? "");
    await deletePromoCode(db, admin, id, { ...(await meta()), reason: "Deleted from admin" });
    revalidatePath("/admin/promos");
  } catch (error) {
    if (isRedirect(error)) throw error;
    fail(error instanceof Error ? error.message : "Unable to delete promo.");
  }
}

export async function seedPlansAction(): Promise<void> {
  try {
    await requirePlatformAdmin(db);
    await ensureDefaultPlans(db);
    revalidatePath("/admin/plans");
  } catch (error) {
    if (isRedirect(error)) throw error;
    fail("Unable to seed plans.");
  }
}

export async function captureMetricsAction(): Promise<void> {
  try {
    await requirePlatformAdmin(db);
    await captureDailyMetricSnapshot(db);
    revalidatePath("/admin");
    revalidatePath("/admin/revenue");
  } catch (error) {
    if (isRedirect(error)) throw error;
    fail("Unable to capture metrics.");
  }
}
