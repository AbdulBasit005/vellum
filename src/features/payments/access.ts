import type { PrismaClient } from "@prisma/client";
import { authorizeApiRequest, type ApiAuthIdentity } from "@/server/api-auth";
import { writeAuditLog } from "@/server/audit";
import { ConflictError, NotFoundError } from "@/server/errors";
import { paymentInputSchema, paymentReverseSchema, PAYMENT_SORTS, PAYMENT_STATUSES } from "@/features/payments/schema";
import { pdfBrandFromOrg } from "@/features/organization/brand";
import { loadOrgBrand } from "@/features/organization/service";
import { paymentReceiptDownloadName, renderPaymentReceiptPdf } from "@/features/payments/pdf";
import {
  getPaymentForOrg,
  getPaymentReceiptForPdf,
  listPayments,
  recordPayment,
  reversePayment,
  toPublicPayment,
} from "@/features/payments/service";

export type AccessSession = ApiAuthIdentity;

export type JsonResponse<T> = {
  status: number;
  body: T;
};

const NOT_FOUND = "Payment not found.";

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
  return { status: 400, body: publicError("Unable to record the payment right now. Please try again.") };
}

export async function handleListPayments(
  db: PrismaClient,
  session: AccessSession | null,
  query: {
    q?: string;
    status?: string;
    sort?: string;
    dir?: string;
    page?: number;
    invoiceId?: string;
    clientId?: string;
  },
) {
  const authz = await authorizeApiRequest(db, session, "payments:read");
  if (!authz.ok) return authz.response;

  const result = await listPayments(db, {
    organizationId: authz.organizationId,
    q: query.q,
    status: PAYMENT_STATUSES.includes(query.status as (typeof PAYMENT_STATUSES)[number])
      ? (query.status as (typeof PAYMENT_STATUSES)[number])
      : "all",
    sort: PAYMENT_SORTS.includes(query.sort as (typeof PAYMENT_SORTS)[number])
      ? (query.sort as (typeof PAYMENT_SORTS)[number])
      : "received",
    dir: query.dir === "asc" ? "asc" : "desc",
    page: query.page,
    invoiceId: query.invoiceId,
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

export async function handleRecordPayment(
  db: PrismaClient,
  session: AccessSession | null,
  raw: Record<string, unknown>,
) {
  const authz = await authorizeApiRequest(db, session, "payments:record");
  if (!authz.ok) return authz.response;
  const parsed = paymentInputSchema.safeParse(raw);
  if (!parsed.success) {
    return { status: 400, body: publicError("Check the payment details and try again.") };
  }
  try {
    const payment = await recordPayment(db, {
      organizationId: authz.organizationId,
      organizationName: authz.organizationName,
      actorUserId: authz.userId,
      actorName: authz.userName,
      data: parsed.data,
    });
    return { status: 201, body: { payment: toPublicPayment(payment) } };
  } catch (error) {
    return mapWriteError(error);
  }
}

export async function handleGetPayment(db: PrismaClient, session: AccessSession | null, paymentId: string) {
  const authz = await authorizeApiRequest(db, session, "payments:read");
  if (!authz.ok) return authz.response;
  const payment = await getPaymentForOrg(db, {
    organizationId: authz.organizationId,
    paymentId,
  });
  if (!payment) return { status: 404, body: publicError(NOT_FOUND) };
  return { status: 200, body: { payment: toPublicPayment(payment) } };
}

export async function handleReversePayment(
  db: PrismaClient,
  session: AccessSession | null,
  paymentId: string,
  raw: Record<string, unknown>,
) {
  const authz = await authorizeApiRequest(db, session, "payments:record");
  if (!authz.ok) return authz.response;
  const parsed = paymentReverseSchema.safeParse(raw);
  if (!parsed.success) {
    return { status: 400, body: publicError("Check the reversal details and try again.") };
  }
  try {
    const payment = await reversePayment(db, {
      organizationId: authz.organizationId,
      actorUserId: authz.userId,
      paymentId,
      reason: parsed.data.reason,
    });
    if (!payment) return { status: 404, body: publicError(NOT_FOUND) };
    return { status: 200, body: { payment: toPublicPayment(payment) } };
  } catch (error) {
    return mapWriteError(error);
  }
}

export async function handleGetPaymentReceipt(
  db: PrismaClient,
  session: AccessSession | null,
  paymentId: string,
  query: { download?: boolean },
) {
  const authz = await authorizeApiRequest(db, session, "payments:read");
  if (!authz.ok) return authz.response;

  const loaded = await getPaymentReceiptForPdf(db, {
    organizationId: authz.organizationId,
    paymentId,
  });
  if (!loaded) {
    return { status: 404, body: publicError(NOT_FOUND) };
  }

  const brand = pdfBrandFromOrg(await loadOrgBrand(db, authz.organizationId));
  const buffer = await renderPaymentReceiptPdf(loaded.snapshot, brand);
  if (query.download) {
    await writeAuditLog(
      {
        organizationId: authz.organizationId,
        actorUserId: authz.userId,
        action: "payment.receipt_downloaded",
        entityType: "payment",
        entityId: loaded.payment.id,
        metadata: { number: loaded.snapshot.number },
      },
      db,
    );
  }

  return {
    status: 200 as const,
    body: {
      buffer,
      filename: paymentReceiptDownloadName(loaded.snapshot.number),
      contentType: "application/pdf" as const,
    },
  };
}

export function responseLeaksPayment(body: unknown, secret: string) {
  if (body instanceof Buffer) {
    return body.toString("latin1").includes(secret) || body.toString("utf8").includes(secret);
  }
  return JSON.stringify(body).includes(secret);
}
