import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { handleAcceptInvitation, handlePreviewInvitation } from "@/features/members/access";
import { apiIdentityFromAuth } from "@/server/api-identity";

type Params = { params: Promise<{ token: string }> };

export async function GET(request: Request, { params }: Params) {
  const { token } = await params;
  const result = await handlePreviewInvitation(db, token, request.headers);
  return NextResponse.json(result.body, { status: result.status });
}

export async function POST(request: Request, { params }: Params) {
  const { token } = await params;
  const result = await handleAcceptInvitation(db, await apiIdentityFromAuth(), token, request.headers);
  return NextResponse.json(result.body, { status: result.status });
}
