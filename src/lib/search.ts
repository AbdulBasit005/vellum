import type { Prisma } from "@prisma/client";

/** Case-insensitive substring match. PostgreSQL `contains` is otherwise case-sensitive. */
export function containsInsensitive(q: string): Prisma.StringFilter {
  return { contains: q, mode: "insensitive" };
}
