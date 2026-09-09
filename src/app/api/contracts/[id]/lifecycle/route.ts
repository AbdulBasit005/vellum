import { NextResponse } from "next/server";
import { apiIdentityFromAuth } from "@/server/api-identity";
import { db } from "@/lib/db";
import {
  handleCancelContract,
  handleCompleteContract,
  handleIssueContract,
  handleReviseContract,
} from "@/features/contracts/access";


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
      ? await handleIssueContract(db, session, id)
      : action === "revise"
        ? await handleReviseContract(db, session, id)
        : action === "complete"
          ? await handleCompleteContract(db, session, id)
          : action === "cancel"
            ? await handleCancelContract(db, session, id)
            : { status: 400, body: { error: "Unknown contract action." } };

  return NextResponse.json(result.body, { status: result.status });
}
