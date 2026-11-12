import type { PrismaClient } from "@prisma/client";
import { writeAdminAuditLog } from "@/server/admin/audit";
import { monthlyMrrForSubscription } from "@/features/admin/revenue/mrr";
import { validatePromoCode } from "@/features/admin/promos/validate";

export type AssignSubscriptionInput = {
  organizationId: string;
  planKey: string;
  interval: "MONTHLY" | "QUARTERLY" | "YEARLY";
  status?: "TRIALING" | "ACTIVE" | "PAST_DUE" | "PAUSED" | "CANCELED";
  promoCode?: string | null;
  trialDays?: number;
  actorAdminId: string;
  reason: string;
  ip?: string | null;
  userAgent?: string | null;
};

function periodEnd(start: Date, interval: string): Date {
  const end = new Date(start);
  if (interval === "QUARTERLY") end.setUTCMonth(end.getUTCMonth() + 3);
  else if (interval === "YEARLY") end.setUTCFullYear(end.getUTCFullYear() + 1);
  else end.setUTCMonth(end.getUTCMonth() + 1);
  return end;
}

function discountEndsAt(
  start: Date,
  duration: string | null | undefined,
  repeatingMonths: number | null | undefined,
  interval: string,
): Date | null {
  if (!duration || duration === "FOREVER") return null;
  if (duration === "ONCE") return periodEnd(start, interval);
  if (duration === "REPEATING") {
    const months = repeatingMonths && repeatingMonths > 0 ? repeatingMonths : 1;
    const end = new Date(start);
    end.setUTCMonth(end.getUTCMonth() + months);
    return end;
  }
  return null;
}

export async function assignSubscription(client: PrismaClient, input: AssignSubscriptionInput) {
  const reason = input.reason.trim();
  if (reason.length < 3) throw new Error("A reason is required.");

  const plan = await client.plan.findUnique({ where: { key: input.planKey } });
  if (!plan || !plan.active) throw new Error("Plan not found or inactive.");

  const intervals = JSON.parse(plan.intervalOptions) as string[];
  if (!intervals.includes(input.interval)) {
    throw new Error("Interval is not available for this plan.");
  }

  let discount: {
    discountType: string | null;
    discountValue: number | null;
    discountCurrency: string | null;
    discountDuration: string | null;
    discountRepeatingMonths: number | null;
    discountEndsAt: Date | null;
    promoCodeId: string | null;
  } = {
    discountType: null,
    discountValue: null,
    discountCurrency: null,
    discountDuration: null,
    discountRepeatingMonths: null,
    discountEndsAt: null,
    promoCodeId: null,
  };

  const now = new Date();
  const status = input.status ?? "ACTIVE";
  const startedAt = now;
  const currentPeriodStart = now;
  const currentPeriodEnd = periodEnd(now, input.interval);
  const trialEndsAt =
    status === "TRIALING"
      ? new Date(now.getTime() + (input.trialDays ?? 14) * 24 * 60 * 60 * 1000)
      : null;

  if (input.promoCode?.trim()) {
    const promo = await client.promoCode.findUnique({
      where: { code: input.promoCode.trim().toUpperCase() },
    });
    const validated = validatePromoCode(promo, {
      planKey: plan.key,
      currency: plan.currency,
      listAmountMinor: plan.amountMinor,
      now,
    });
    if (!validated.ok) throw new Error(`Promo rejected: ${validated.reason}`);
    discount = {
      discountType: validated.type,
      discountValue: validated.value,
      discountCurrency: validated.currency,
      discountDuration: validated.discountDuration,
      discountRepeatingMonths: validated.repeatingMonths,
      discountEndsAt: discountEndsAt(
        startedAt,
        validated.discountDuration,
        validated.repeatingMonths,
        input.interval,
      ),
      promoCodeId: promo!.id,
    };
  }

  const existing = await client.subscription.findUnique({
    where: { organizationId: input.organizationId },
  });

  const mrrSnapshot = monthlyMrrForSubscription({
    id: "preview",
    planKey: plan.key,
    status,
    interval: input.interval,
    amountMinor: plan.amountMinor,
    currency: plan.currency,
    discountType: discount.discountType,
    discountValue: discount.discountValue,
    discountCurrency: discount.discountCurrency,
    discountDuration: discount.discountDuration,
    discountEndsAt: discount.discountEndsAt,
  });

  const subscription = await client.$transaction(async (tx) => {
    const row = existing
      ? await tx.subscription.update({
          where: { id: existing.id },
          data: {
            planId: plan.id,
            status,
            interval: input.interval,
            amountMinor: plan.amountMinor,
            currency: plan.currency,
            ...discount,
            startedAt: existing.startedAt,
            currentPeriodStart,
            currentPeriodEnd,
            trialEndsAt,
            canceledAt: status === "CANCELED" ? now : null,
            cancelAtPeriodEnd: false,
            provider: "manual",
          },
        })
      : await tx.subscription.create({
          data: {
            organizationId: input.organizationId,
            planId: plan.id,
            status,
            interval: input.interval,
            amountMinor: plan.amountMinor,
            currency: plan.currency,
            ...discount,
            startedAt,
            currentPeriodStart,
            currentPeriodEnd,
            trialEndsAt,
            provider: "manual",
          },
        });

    if (discount.promoCodeId && !existing) {
      await tx.promoRedemption.create({
        data: {
          promoCodeId: discount.promoCodeId,
          organizationId: input.organizationId,
          subscriptionId: row.id,
          discountType: discount.discountType!,
          discountValue: discount.discountValue!,
          currency: discount.discountCurrency,
        },
      });
      await tx.promoCode.update({
        where: { id: discount.promoCodeId },
        data: { redeemedCount: { increment: 1 } },
      });
    }

    await tx.subscriptionEvent.create({
      data: {
        subscriptionId: row.id,
        organizationId: input.organizationId,
        type: existing ? "PLAN_CHANGED" : "CREATED",
        fromStatus: existing?.status ?? null,
        toStatus: status,
        fromPlanId: existing?.planId ?? null,
        toPlanId: plan.id,
        mrrMinorSnapshot: Math.round(mrrSnapshot),
        currency: plan.currency,
        metadataJson: JSON.stringify({ reason }),
      },
    });

    await writeAdminAuditLog(
      {
        actorAdminId: input.actorAdminId,
        action: existing ? "billing.subscription.updated" : "billing.subscription.created",
        targetType: "subscription",
        targetId: row.id,
        reason,
        before: existing
          ? { planId: existing.planId, status: existing.status }
          : null,
        after: { planId: plan.id, status, organizationId: input.organizationId },
        ip: input.ip,
        userAgent: input.userAgent,
      },
      tx,
    );

    return row;
  });

  return subscription;
}
