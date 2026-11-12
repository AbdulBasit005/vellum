import type { PrismaClient } from "@prisma/client";
import { DEFAULT_PLAN_SEEDS } from "@/features/admin/billing/plans";

/** Idempotent plan catalog upsert by key. */
export async function ensureDefaultPlans(client: PrismaClient) {
  for (const seed of DEFAULT_PLAN_SEEDS) {
    await client.plan.upsert({
      where: { key: seed.key },
      create: {
        key: seed.key,
        name: seed.name,
        intervalOptions: JSON.stringify(seed.intervalOptions),
        amountMinor: seed.amountMinor,
        currency: seed.currency,
        entitlementsJson: JSON.stringify(seed.entitlements),
        sortOrder: seed.sortOrder,
        active: true,
      },
      update: {
        name: seed.name,
        intervalOptions: JSON.stringify(seed.intervalOptions),
        amountMinor: seed.amountMinor,
        currency: seed.currency,
        entitlementsJson: JSON.stringify(seed.entitlements),
        sortOrder: seed.sortOrder,
        active: true,
      },
    });
  }
}
