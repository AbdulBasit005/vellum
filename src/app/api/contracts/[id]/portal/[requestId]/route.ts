import { NextResponse } from "next/server";
import { apiIdentityFromAuth } from "@/server/api-identity";
import { db } from "@/lib/db";
import { handleRevokeSigningRequest } from "@/features/portal/access";


export async function POST(
  request: Request,
  context: { params: Promise<{ id: string; requestId: string }> },
) {
  const { id, requestId } = await context.params;
  let action = "";
  try {
    const raw = (await request.json()) as { action?: unknown };
    action = typeof raw.action === "string" ? raw.action : "";
  } catch {
    return NextResponse.json({ error: "Send a JSON body." }, { status: 400 });
  }
  if (action !== "revoke") {
    return NextResponse.json({ error: "Unknown invitation action." }, { status: 400 });
  }
  const result = await handleRevokeSigningRequest(db, await apiIdentityFromAuth(), id, requestId);
  return NextResponse.json(result.body, { status: result.status });
}
