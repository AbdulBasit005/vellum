import type { Prisma } from "@prisma/client";

/**
 * Take a row lock for the rest of the current transaction so concurrent
 * payment writes cannot both observe the same outstanding balance.
 */
export async function lockInvoiceRow(
  tx: Prisma.TransactionClient,
  input: { id: string; organizationId: string },
) {
  const rows = await tx.$queryRaw<{ id: string }[]>`
    SELECT "id" FROM "Invoice"
    WHERE "id" = ${input.id}
      AND "organizationId" = ${input.organizationId}
      AND "deletedAt" IS NULL
    FOR UPDATE
  `;
  return rows[0] ?? null;
}
