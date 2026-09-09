import type { PrismaClient } from "@prisma/client";
import type { AccessSession, JsonResponse } from "@/features/contracts/access";
import { pdfDownloadName } from "@/features/documents/filename";
import { renderContractPdf } from "@/features/documents/pdf";
import { getContractSnapshotForPdf } from "@/features/documents/service";
import { documentModelFromSnapshot } from "@/features/documents/snapshot";
import { loadOrgBrand } from "@/features/organization/service";
import { pdfBrandFromOrg } from "@/features/organization/brand";
import { writeAuditLog } from "@/server/audit";
import { authorizeApiRequest } from "@/server/api-auth";

const NOT_FOUND = "Contract not found.";

function publicError(message: string) {
  return { error: message };
}

export type PdfSuccess = {
  buffer: Buffer;
  filename: string;
  contentType: "application/pdf";
};

export async function handleGetContractPdf(
  db: PrismaClient,
  session: AccessSession | null,
  contractId: string,
  query: { version?: string; download?: boolean },
): Promise<JsonResponse<{ error: string }> | { status: 200; body: PdfSuccess }> {
  const authz = await authorizeApiRequest(db, session, "contracts:read");
  if (!authz.ok) return authz.response;

  let version: number | undefined;
  if (query.version != null && query.version.trim() !== "") {
    const parsed = Number.parseInt(query.version, 10);
    if (!Number.isInteger(parsed) || parsed < 1) {
      return { status: 404, body: publicError(NOT_FOUND) };
    }
    version = parsed;
  }

  const loaded = await getContractSnapshotForPdf(db, {
    organizationId: authz.organizationId,
    contractId,
    version,
  });
  if (!loaded) {
    return { status: 404, body: publicError(NOT_FOUND) };
  }

  const model = documentModelFromSnapshot(loaded.snapshot);
  const brand = pdfBrandFromOrg(await loadOrgBrand(db, authz.organizationId));
  const buffer = await renderContractPdf(model, { brand });
  const filename = pdfDownloadName(loaded.snapshot.title, loaded.snapshot.version);

  if (query.download) {
    await writeAuditLog(
      {
        organizationId: authz.organizationId,
        actorUserId: authz.userId,
        action: "contract.pdf_downloaded",
        entityType: "contract",
        entityId: loaded.contractId,
        metadata: {
          version: loaded.snapshot.version,
          templateVersion: loaded.snapshot.templateVersion,
        },
      },
      db,
    );
  }

  return {
    status: 200,
    body: {
      buffer,
      filename,
      contentType: "application/pdf",
    },
  };
}

export function responseLeaksDocument(body: unknown, secret: string) {
  if (body instanceof Buffer) {
    return body.toString("latin1").includes(secret) || body.toString("utf8").includes(secret);
  }
  return JSON.stringify(body).includes(secret);
}
