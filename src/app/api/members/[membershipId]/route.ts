import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { handleChangeMemberRole, handleRevokeMember } from "@/features/members/access";
import { apiIdentityFromAuth } from "@/server/api-identity";

type Params = { params: Promise<{ membershipId: string }> };

export async function PATCH(request: Request, { params }: Params) {
  const { membershipId } = await params;
  let raw: Record<string, unknown> = {};
  try {
    raw = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Send a JSON body." }, { status: 400 });
  }
  const result = await handleChangeMemberRole(db, await apiIdentityFromAuth(), membershipId, raw);
  return NextResponse.json(result.body, { status: result.status });
}

export async function DELETE(_request: Request, { params }: Params) {
  const { membershipId } = await params;
  const result = await handleRevokeMember(db, await apiIdentityFromAuth(), membershipId);
  return NextResponse.json(result.body, { status: result.status });
}
