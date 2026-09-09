import type { PrismaClient } from "@prisma/client";
import { authorizeApiRequest, type ApiAuthIdentity } from "@/server/api-auth";
import { writeAuditLog } from "@/server/audit";
import { ConflictError, NotFoundError } from "@/server/errors";
import { invoiceInputSchema, INVOICE_SORTS, INVOICE_STATUSES } from "@/features/invoices/schema";
import { invoicePdfDownloadName, renderInvoicePdf } from "@/features/invoices/pdf";
import { pdfBrandFromOrg } from "@/features/organization/brand";
import { loadOrgBrand } from "@/features/organization/service";
import {
  createInvoice,
  getInvoiceDetailForOrg,
  getInvoiceSnapshotForPdf,
  issueInvoice,
  listInvoices,
  toPublicInvoice,
  updateDraftInvoice,
  voidInvoice,
} from "@/features/invoices/service";

export type AccessSession = ApiAuthIdentity;

export type JsonResponse<T> = {
  status: number;
  body: T;
};

const NOT_FOUND = "Invoice not found.";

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
  return { status: 400, body: publicError("Unable to update the invoice right now. Please try again.") };
}

export async function handleListInvoices(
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
  const authz = await authorizeApiRequest(db, session, "invoices:read");
  if (!authz.ok) return authz.response;

  const result = await listInvoices(db, {
    organizationId: authz.organizationId,
    q: query.q,
    status: INVOICE_STATUSES.includes(query.status as (typeof INVOICE_STATUSES)[number])
      ? (query.status as (typeof INVOICE_STATUSES)[number])
      : "all",
    sort: INVOICE_SORTS.includes(query.sort as (typeof INVOICE_SORTS)[number])
      ? (query.sort as (typeof INVOICE_SORTS)[number])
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

export async function handleCreateInvoice(
  db: PrismaClient,
  session: AccessSession | null,
  raw: Record<string, unknown>,
) {
  const authz = await authorizeApiRequest(db, session, "invoices:write");
  if (!authz.ok) return authz.response;
  const parsed = invoiceInputSchema.safeParse(raw);
  if (!parsed.success) {
    return { status: 400, body: publicError("Check the invoice details and try again.") };
  }
  try {
    const invoice = await createInvoice(db, {
      organizationId: authz.organizationId,
      organizationName: authz.organizationName,
      actorUserId: authz.userId,
      data: parsed.data,
    });
    return { status: 201, body: { invoice: toPublicInvoice(invoice) } };
  } catch (error) {
    return mapWriteError(error);
  }
}

export async function handleGetInvoice(db: PrismaClient, session: AccessSession | null, invoiceId: string) {
  const authz = await authorizeApiRequest(db, session, "invoices:read");
  if (!authz.ok) return authz.response;
  const invoice = await getInvoiceDetailForOrg(db, {
    organizationId: authz.organizationId,
    invoiceId,
  });
  if (!invoice) return { status: 404, body: publicError(NOT_FOUND) };
  return { status: 200, body: { invoice: toPublicInvoice(invoice) } };
}

export async function handleUpdateInvoice(
  db: PrismaClient,
  session: AccessSession | null,
  invoiceId: string,
  raw: Record<string, unknown>,
) {
  const authz = await authorizeApiRequest(db, session, "invoices:write");
  if (!authz.ok) return authz.response;
  const parsed = invoiceInputSchema.safeParse(raw);
  if (!parsed.success) {
    return { status: 400, body: publicError("Check the invoice details and try again.") };
  }
  try {
    const invoice = await updateDraftInvoice(db, {
      organizationId: authz.organizationId,
      actorUserId: authz.userId,
      invoiceId,
      data: parsed.data,
    });
    if (!invoice) return { status: 404, body: publicError(NOT_FOUND) };
    return { status: 200, body: { invoice: toPublicInvoice(invoice) } };
  } catch (error) {
    return mapWriteError(error);
  }
}

export async function handleIssueInvoice(db: PrismaClient, session: AccessSession | null, invoiceId: string) {
  const authz = await authorizeApiRequest(db, session, "invoices:write");
  if (!authz.ok) return authz.response;
  try {
    const invoice = await issueInvoice(db, {
      organizationId: authz.organizationId,
      organizationName: authz.organizationName,
      actorUserId: authz.userId,
      invoiceId,
    });
    if (!invoice) return { status: 404, body: publicError(NOT_FOUND) };
    return { status: 200, body: { invoice: toPublicInvoice(invoice) } };
  } catch (error) {
    return mapWriteError(error);
  }
}

export async function handleVoidInvoice(db: PrismaClient, session: AccessSession | null, invoiceId: string) {
  const authz = await authorizeApiRequest(db, session, "invoices:write");
  if (!authz.ok) return authz.response;
  try {
    const invoice = await voidInvoice(db, {
      organizationId: authz.organizationId,
      actorUserId: authz.userId,
      invoiceId,
    });
    if (!invoice) return { status: 404, body: publicError(NOT_FOUND) };
    return { status: 200, body: { invoice: toPublicInvoice(invoice) } };
  } catch (error) {
    return mapWriteError(error);
  }
}

export async function handleGetInvoicePdf(
  db: PrismaClient,
  session: AccessSession | null,
  invoiceId: string,
  query: { version?: string; download?: boolean },
) {
  const authz = await authorizeApiRequest(db, session, "invoices:read");
  if (!authz.ok) return authz.response;

  let version: number | undefined;
  if (query.version != null && query.version.trim() !== "") {
    const parsed = Number.parseInt(query.version, 10);
    if (!Number.isInteger(parsed) || parsed < 1) {
      return { status: 404, body: publicError(NOT_FOUND) };
    }
    version = parsed;
  }

  const loaded = await getInvoiceSnapshotForPdf(db, {
    organizationId: authz.organizationId,
    invoiceId,
    version,
  });
  if (!loaded) {
    return { status: 404, body: publicError(NOT_FOUND) };
  }

  const brand = pdfBrandFromOrg(await loadOrgBrand(db, authz.organizationId));
  const buffer = await renderInvoicePdf(loaded.snapshot, brand);
  if (query.download) {
    await writeAuditLog(
      {
        organizationId: authz.organizationId,
        actorUserId: authz.userId,
        action: "invoice.pdf_downloaded",
        entityType: "invoice",
        entityId: loaded.invoice.id,
        metadata: { version: loaded.snapshot.version, number: loaded.snapshot.number },
      },
      db,
    );
  }

  return {
    status: 200 as const,
    body: {
      buffer,
      filename: invoicePdfDownloadName(loaded.snapshot.number),
      contentType: "application/pdf" as const,
    },
  };
}

export function responseLeaksInvoice(body: unknown, secret: string) {
  if (body instanceof Buffer) {
    return body.toString("latin1").includes(secret) || body.toString("utf8").includes(secret);
  }
  return JSON.stringify(body).includes(secret);
}
