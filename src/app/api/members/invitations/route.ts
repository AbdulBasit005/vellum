import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { handleCreateInvitation, handleListInvitations } from "@/features/members/access";
import { apiIdentityFromAuth } from "@/server/api-identity";

export async function GET() {
  const result = await handleListInvitations(db, await apiIdentityFromAuth());
  return NextResponse.json(result.body, { status: result.status });
}

export async function POST(request: Request) {
  let raw: Record<string, unknown> = {};
  try {
    raw = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Send a JSON body." }, { status: 400 });
  }
  const result = await handleCreateInvitation(db, await apiIdentityFromAuth(), raw, request.headers);
  return NextResponse.json(result.body, { status: result.status });
}
