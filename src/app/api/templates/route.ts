import { NextResponse } from "next/server";
import { apiIdentityFromAuth } from "@/server/api-identity";
import { db } from "@/lib/db";
import { handleCreateTemplate, handleListTemplates } from "@/features/templates/access";


export async function GET(request: Request) {
  const url = new URL(request.url);
  const result = await handleListTemplates(db, await apiIdentityFromAuth(), {
    q: url.searchParams.get("q") ?? undefined,
    status: url.searchParams.get("status") ?? undefined,
    page: Number.parseInt(url.searchParams.get("page") ?? "1", 10) || 1,
  });
  return NextResponse.json(result.body, { status: result.status });
}

export async function POST(request: Request) {
  let raw: Record<string, unknown> = {};
  try {
    raw = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Send a JSON body." }, { status: 400 });
  }
  const result = await handleCreateTemplate(db, await apiIdentityFromAuth(), raw);
  return NextResponse.json(result.body, { status: result.status });
}
