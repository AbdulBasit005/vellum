import type { PrismaClient } from "@prisma/client";
import { authorizeApiRequest, type ApiAuthIdentity } from "@/server/api-auth";
import { writeAuditLog } from "@/server/audit";
import { ConflictError, NotFoundError } from "@/server/errors";
import {
  QUOTATION_SORTS,
  QUOTATION_STATUSES,
  quotationInputSchema,
} from "@/features/quotations/schema";
import { quotationPdfDownloadName, renderQuotationPdf } from "@/features/quotations/pdf";
import { pdfBrandFromOrg } from "@/features/organization/brand";
import { loadOrgBrand } from "@/features/organization/service";
import {
  acceptQuotation,
  createQuotation,
  declineQuotation,
  getQuotationDetailForOrg,
  getQuotationForPdf,
  issueQuotation,
  listQuotations,
  toPublicQuotation,
  updateDraftQuotation,
  voidQuotation,
} from "@/features/quotations/service";

export type AccessSession = ApiAuthIdentity;

export type JsonResponse<T> = {
  status: number;
  body: T;
};

const NOT_FOUND = "Quotation not found.";

function publicError(message: string) {
  return { error: message };
}

function mapWriteError(error: unknown): JsonResponse<{ error: string }> {
  if (error instanceof NotFoundError) {
    return { status: 404, body: publicError(error.message) };
  }
  if (error instanceof ConflictError) {
    return { status: 409, body: publicError(error.message) };
  }
  return { status: 400, body: publicError("Unable to update the quotation right now. Please try again.") };
}

export async function handleListQuotations(
  db: PrismaClient,
  session: AccessSession | null,
  query: {
    q?: string;
    status?: string;
    sort?: string;
    dir?: string;
    page?: number;
    clientId?: string;
  },
) {
  const authz = await authorizeApiRequest(db, session, "quotations:read");
  if (!authz.ok) return authz.response;

  const result = await listQuotations(db, {
    organizationId: authz.organizationId,
    q: query.q,
    status: QUOTATION_STATUSES.includes(query.status as (typeof QUOTATION_STATUSES)[number])
      ? (query.status as (typeof QUOTATION_STATUSES)[number])
      : "all",
    sort: QUOTATION_SORTS.includes(query.sort as (typeof QUOTATION_SORTS)[number])
      ? (query.sort as (typeof QUOTATION_SORTS)[number])
      : "updated",
    dir: query.dir === "asc" ? "asc" : "desc",
    page: query.page,
    clientId: query.clientId,
  });

  return {
    status: 200,
    body: {
      items: result.items,
      total: result.total,
      page: result.page,
      pageCount: result.pageCount,
    },
  };
}

export async function handleCreateQuotation(
  db: PrismaClient,
  session: AccessSession | null,
  raw: Record<string, unknown>,
) {
  const authz = await authorizeApiRequest(db, session, "quotations:write");
  if (!authz.ok) return authz.response;
  const parsed = quotationInputSchema.safeParse(raw);
  if (!parsed.success) {
    return { status: 400, body: publicError("Check the quotation details and try again.") };
  }
  try {
    const quotation = await createQuotation(db, {
      organizationId: authz.organizationId,
      organizationName: authz.organizationName,
      actorUserId: authz.userId,
      data: parsed.data,
    });
    return { status: 201, body: { quotation: toPublicQuotation(quotation) } };
  } catch (error) {
    return mapWriteError(error);
  }
}

export async function handleGetQuotation(
  db: PrismaClient,
  session: AccessSession | null,
  quotationId: string,
) {
  const authz = await authorizeApiRequest(db, session, "quotations:read");
  if (!authz.ok) return authz.response;
  const quotation = await getQuotationDetailForOrg(db, {
    organizationId: authz.organizationId,
    quotationId,
  });
  if (!quotation) return { status: 404, body: publicError(NOT_FOUND) };
  return { status: 200, body: { quotation: toPublicQuotation(quotation) } };
}

export async function handleUpdateQuotation(
  db: PrismaClient,
  session: AccessSession | null,
  quotationId: string,
  raw: Record<string, unknown>,
) {
  const authz = await authorizeApiRequest(db, session, "quotations:write");
  if (!authz.ok) return authz.response;
  const parsed = quotationInputSchema.safeParse(raw);
  if (!parsed.success) {
    return { status: 400, body: publicError("Check the quotation details and try again.") };
  }
  try {
    const quotation = await updateDraftQuotation(db, {
      organizationId: authz.organizationId,
      actorUserId: authz.userId,
      quotationId,
      data: parsed.data,
    });
    if (!quotation) return { status: 404, body: publicError(NOT_FOUND) };
    return { status: 200, body: { quotation: toPublicQuotation(quotation) } };
  } catch (error) {
    return mapWriteError(error);
  }
}

export async function handleIssueQuotation(
  db: PrismaClient,
  session: AccessSession | null,
  quotationId: string,
) {
  const authz = await authorizeApiRequest(db, session, "quotations:write");
  if (!authz.ok) return authz.response;
  try {
    const quotation = await issueQuotation(db, {
      organizationId: authz.organizationId,
      organizationName: authz.organizationName,
      actorUserId: authz.userId,
      quotationId,
    });
    if (!quotation) return { status: 404, body: publicError(NOT_FOUND) };
    return { status: 200, body: { quotation: toPublicQuotation(quotation) } };
  } catch (error) {
    return mapWriteError(error);
  }
}

export async function handleAcceptQuotation(
  db: PrismaClient,
  session: AccessSession | null,
  quotationId: string,
) {
  const authz = await authorizeApiRequest(db, session, "quotations:write");
  if (!authz.ok) return authz.response;
  try {
    const quotation = await acceptQuotation(db, {
      organizationId: authz.organizationId,
      actorUserId: authz.userId,
      quotationId,
    });
    if (!quotation) return { status: 404, body: publicError(NOT_FOUND) };
    return { status: 200, body: { quotation: toPublicQuotation(quotation) } };
  } catch (error) {
    return mapWriteError(error);
  }
}

export async function handleDeclineQuotation(
  db: PrismaClient,
  session: AccessSession | null,
  quotationId: string,
) {
  const authz = await authorizeApiRequest(db, session, "quotations:write");
  if (!authz.ok) return authz.response;
  try {
    const quotation = await declineQuotation(db, {
      organizationId: authz.organizationId,
      actorUserId: authz.userId,
      quotationId,
    });
    if (!quotation) return { status: 404, body: publicError(NOT_FOUND) };
    return { status: 200, body: { quotation: toPublicQuotation(quotation) } };
  } catch (error) {
    return mapWriteError(error);
  }
}

export async function handleVoidQuotation(
  db: PrismaClient,
  session: AccessSession | null,
  quotationId: string,
) {
  const authz = await authorizeApiRequest(db, session, "quotations:write");
  if (!authz.ok) return authz.response;
  try {
    const quotation = await voidQuotation(db, {
      organizationId: authz.organizationId,
      actorUserId: authz.userId,
      quotationId,
    });
    if (!quotation) return { status: 404, body: publicError(NOT_FOUND) };
    return { status: 200, body: { quotation: toPublicQuotation(quotation) } };
  } catch (error) {
    return mapWriteError(error);
  }
}

export async function handleGetQuotationPdf(
  db: PrismaClient,
  session: AccessSession | null,
  quotationId: string,
  query: { download?: boolean },
) {
  const authz = await authorizeApiRequest(db, session, "quotations:read");
  if (!authz.ok) return authz.response;

  const loaded = await getQuotationForPdf(db, {
    organizationId: authz.organizationId,
    organizationName: authz.organizationName,
    quotationId,
  });
  if (!loaded) {
    return { status: 404, body: publicError(NOT_FOUND) };
  }

  const brand = pdfBrandFromOrg(await loadOrgBrand(db, authz.organizationId));
  const buffer = await renderQuotationPdf(loaded.model, brand);
  if (query.download) {
    await writeAuditLog(
      {
        organizationId: authz.organizationId,
        actorUserId: authz.userId,
        action: "quotation.pdf_downloaded",
        entityType: "quotation",
        entityId: loaded.quotation.id,
        metadata: { number: loaded.model.number, title: loaded.model.title },
      },
      db,
    );
  }

  return {
    status: 200 as const,
    body: {
      buffer,
      filename: quotationPdfDownloadName(loaded.model.number),
      contentType: "application/pdf" as const,
    },
  };
}
