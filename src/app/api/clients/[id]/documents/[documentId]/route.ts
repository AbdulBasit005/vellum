import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { Readable } from "node:stream";
import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { resolvePrivateFile } from "@/features/clients/files";
import { getClientDocumentForOrg } from "@/features/clients/service";
import { authorizeApiRequest } from "@/server/api-auth";
import { apiIdentityFromAuth } from "@/server/api-identity";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string; documentId: string }> },
) {
  const authz = await authorizeApiRequest(db, await apiIdentityFromAuth(), "clients:read");
  if (!authz.ok) {
    return NextResponse.json(authz.response.body, { status: authz.response.status });
  }

  const { id, documentId } = await context.params;
  const document = await getClientDocumentForOrg(db, {
    organizationId: authz.organizationId,
    clientId: id,
    documentId,
  });

  if (!document) {
    return NextResponse.json({ error: "Document not found." }, { status: 404 });
  }

  const filePath = resolvePrivateFile(document.storageKey);
  try {
    await stat(filePath);
  } catch {
    return NextResponse.json({ error: "Document not found." }, { status: 404 });
  }

  const stream = Readable.toWeb(createReadStream(filePath));
  return new Response(stream as ReadableStream, {
    headers: {
      "Content-Type": document.contentType,
      "Content-Disposition": `attachment; filename="${document.fileName.replaceAll('"', "")}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
