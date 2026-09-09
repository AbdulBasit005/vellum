import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { handleCancelInvitation, handleResendInvitation } from "@/features/members/access";
import { apiIdentityFromAuth } from "@/server/api-identity";

type Params = { params: Promise<{ invitationId: string }> };

export async function POST(request: Request, { params }: Params) {
  const { invitationId } = await params;
  const url = new URL(request.url);
  const action = url.searchParams.get("action");
  const identity = await apiIdentityFromAuth();

  if (action === "resend") {
    const result = await handleResendInvitation(db, identity, invitationId, request.headers);
    return NextResponse.json(result.body, { status: result.status });
  }
  if (action === "cancel") {
    const result = await handleCancelInvitation(db, identity, invitationId);
    return NextResponse.json(result.body, { status: result.status });
  }

  return NextResponse.json({ error: "Unknown invitation action." }, { status: 400 });
}
