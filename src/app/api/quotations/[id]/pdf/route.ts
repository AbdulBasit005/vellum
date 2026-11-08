import { NextResponse } from "next/server";
import { apiIdentityFromAuth } from "@/server/api-identity";
import { db } from "@/lib/db";
import { handleGetQuotationPdf } from "@/features/quotations/access";
import { safeContentDisposition } from "@/features/documents/filename";

export const runtime = "nodejs";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  const url = new URL(request.url);
  const result = await handleGetQuotationPdf(db, await apiIdentityFromAuth(), id, {
    download: url.searchParams.get("download") === "1",
  });

  if (result.status !== 200 || !("buffer" in result.body)) {
    return NextResponse.json("error" in result.body ? result.body : { error: "Quotation not found." }, {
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
