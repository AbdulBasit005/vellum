import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { handleAcceptPortal, handleDeclinePortal } from "@/features/portal/access";
import { enforcePortalHttpRateLimit } from "@/server/rate-limit";

export const runtime = "nodejs";

export async function POST(
  request: Request,
  context: { params: Promise<{ token: string }> },
) {
  const { token } = await context.params;
  const limited = await enforcePortalHttpRateLimit(request.headers);
  if (limited) return limited;
  let action = "";
  try {
    const raw = (await request.json()) as { action?: unknown };
    action = typeof raw.action === "string" ? raw.action : "";
  } catch {
    return NextResponse.json({ error: "Send a JSON body." }, { status: 400 });
  }

  if (action === "accept") {
    const result = await handleAcceptPortal(db, token);
    return NextResponse.json(result.body, { status: result.status });
  }
  if (action === "decline") {
    const result = await handleDeclinePortal(db, token);
    return NextResponse.json(result.body, { status: result.status });
  }
  return NextResponse.json({ error: "Unknown invitation action." }, { status: 400 });
}
