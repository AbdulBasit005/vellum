import { NextResponse } from "next/server";
import { apiIdentityFromAuth } from "@/server/api-identity";
import { db } from "@/lib/db";
import {
  handleAcceptQuotation,
  handleDeclineQuotation,
  handleIssueQuotation,
  handleVoidQuotation,
} from "@/features/quotations/access";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  let action = "";
  try {
    const raw = (await request.json()) as { action?: unknown };
    action = typeof raw.action === "string" ? raw.action : "";
  } catch {
    return NextResponse.json({ error: "Send a JSON body." }, { status: 400 });
  }

  const session = await apiIdentityFromAuth();
  const result =
    action === "issue"
      ? await handleIssueQuotation(db, session, id)
      : action === "accept"
        ? await handleAcceptQuotation(db, session, id)
        : action === "decline"
          ? await handleDeclineQuotation(db, session, id)
          : action === "void"
            ? await handleVoidQuotation(db, session, id)
            : { status: 400, body: { error: "Unknown quotation action." } };

  return NextResponse.json(result.body, { status: result.status });
}
