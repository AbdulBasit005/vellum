import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { handleGetPortalPdf } from "@/features/portal/access";
import { safeContentDisposition } from "@/features/documents/filename";
import { enforcePortalHttpRateLimit } from "@/server/rate-limit";

export const runtime = "nodejs";

export async function GET(
  request: Request,
  context: { params: Promise<{ token: string }> },
) {
  const { token } = await context.params;
  const limited = await enforcePortalHttpRateLimit(request.headers);
  if (limited) return limited;
  const url = new URL(request.url);
  const result = await handleGetPortalPdf(db, token, {
    download: url.searchParams.get("download") === "1",
  });

  if (result.status !== 200 || !("buffer" in result.body)) {
    return NextResponse.json("error" in result.body ? result.body : { error: "This invitation is no longer valid." }, {
      status: result.status !== 200 ? result.status : 404,
    });
  }

  const bytes = new Uint8Array(result.body.buffer);
  return new Response(bytes, {
    status: 200,
    headers: {
      "Content-Type": result.body.contentType,
      "Content-Disposition": safeContentDisposition(
        result.body.filename,
        url.searchParams.get("download") === "1",
      ),
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
