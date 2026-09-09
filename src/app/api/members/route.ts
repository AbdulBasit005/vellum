import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { handleListMembers } from "@/features/members/access";
import { apiIdentityFromAuth } from "@/server/api-identity";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const result = await handleListMembers(db, await apiIdentityFromAuth(), {
    q: url.searchParams.get("q") ?? undefined,
    page: Number.parseInt(url.searchParams.get("page") ?? "1", 10) || 1,
  });
  return NextResponse.json(result.body, { status: result.status });
}
