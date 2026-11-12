import { PrismaClient } from "@prisma/client";
import { ensureDefaultPlans } from "@/features/admin/billing/seed-plans";

async function main() {
  const db = new PrismaClient();
  try {
    await ensureDefaultPlans(db);
    console.log("Default plans upserted: free, pro, business.");
  } finally {
    await db.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
