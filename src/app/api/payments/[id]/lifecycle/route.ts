import { NextResponse } from "next/server";
import { apiIdentityFromAuth } from "@/server/api-identity";
import { db } from "@/lib/db";
import { handleReversePayment } from "@/features/payments/access";


export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  let raw: Record<string, unknown> = {};
  try {
    raw = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Send a JSON body." }, { status: 400 });
  }

  const action = typeof raw.action === "string" ? raw.action : "";
  if (action !== "reverse") {
    return NextResponse.json({ error: "Unknown payment action." }, { status: 400 });
  }

  const result = await handleReversePayment(db, await apiIdentityFromAuth(), id, raw);
  return NextResponse.json(result.body, { status: result.status });
}
