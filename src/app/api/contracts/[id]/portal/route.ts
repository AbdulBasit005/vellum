import { NextResponse } from "next/server";
import { apiIdentityFromAuth } from "@/server/api-identity";
import { db } from "@/lib/db";
import { handleCreateSigningRequest, handleListSigningRequests } from "@/features/portal/access";


export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  const result = await handleListSigningRequests(db, await apiIdentityFromAuth(), id);
  return NextResponse.json(result.body, { status: result.status });
}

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
  const result = await handleCreateSigningRequest(db, await apiIdentityFromAuth(), id, raw);
  return NextResponse.json(result.body, { status: result.status });
}
