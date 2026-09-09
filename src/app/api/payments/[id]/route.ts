import { NextResponse } from "next/server";
import { apiIdentityFromAuth } from "@/server/api-identity";
import { db } from "@/lib/db";
import { handleGetPayment } from "@/features/payments/access";


export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  const result = await handleGetPayment(db, await apiIdentityFromAuth(), id);
  return NextResponse.json(result.body, { status: result.status });
}
