import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { handleCompleteSignature } from "@/features/signatures/access";
import { requestMetadata } from "@/lib/request-meta";
import { enforcePortalHttpRateLimit } from "@/server/rate-limit";

export const runtime = "nodejs";

export async function POST(
  request: Request,
  context: { params: Promise<{ token: string }> },
) {
  const { token } = await context.params;
  const limited = await enforcePortalHttpRateLimit(request.headers);
  if (limited) return limited;
  let raw: Record<string, unknown> = {};
  try {
    raw = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Send a JSON body." }, { status: 400 });
  }

  const result = await handleCompleteSignature(db, token, raw, requestMetadata(request.headers));
  return NextResponse.json(result.body, { status: result.status });
}
