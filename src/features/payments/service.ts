import type { Prisma, PrismaClient } from "@prisma/client";
import { getInvoiceDetailForOrg } from "@/features/invoices/service";
import { assertRecordableAmount, derivedPayableStatus, outstandingCents } from "@/features/payments/ledger";
import {
  PAGE_SIZE,
  type PaymentInput,
  type PaymentSort,
  type PaymentStatus,
} from "@/features/payments/schema";
import { receiptFromPayment } from "@/features/payments/snapshot";
import { containsInsensitive } from "@/lib/search";
import { notifyPaymentRecorded, notifyPaymentReversed } from "@/features/notifications/events";
import { writeAuditLog } from "@/server/audit";
import { ConflictError, NotFoundError } from "@/server/errors";
import { lockInvoiceRow } from "@/server/row-lock";
import { forOrganization } from "@/server/tenant";

type OrgScope = { organizationId: string };

function paymentScope(organizationId: string, paymentId: string) {
  return {
    id: paymentId,
    ...forOrganization(organizationId),
  };
}

function isUniqueNumber(error: unknown) {
  if (!error || typeof error !== "object" || !("code" in error)) return false;
  return error.code === "P2002";
}

const publicSelect = {
  invoice: { select: { id: true, number: true, totalCents: true, currency: true, status: true } },
  client: { select: { id: true, name: true, company: true } },
  recordedBy: { select: { id: true, name: true } },
} satisfies Prisma.PaymentInclude;

export function toPublicPayment<
  T extends {
    organizationId: string;
    invoice?: { id: string; number: string } | null;
    client?: { id: string; name: string; company: string | null } | null;
    recordedBy?: { id: string; name: string } | null;
  },
>(payment: T) {
  const { organizationId: _organizationId, invoice, client, recordedBy, ...rest } = payment as T & {
    invoice?: T["invoice"];
    client?: T["client"];
    recordedBy?: T["recordedBy"];
  };
  void _organizationId;
  return {
    ...rest,
    invoice: invoice ? { id: invoice.id, number: invoice.number } : null,
    client: client ? { id: client.id, name: client.name, company: client.company } : null,
    recordedBy: recordedBy ? { id: recordedBy.id, name: recordedBy.name } : null,
  };
}

export async function nextPaymentNumber(db: PrismaClient | Prisma.TransactionClient, organizationId: string) {
  const year = new Date().getUTCFullYear();
  const prefix = `PAY-${year}-`;
  const last = await db.payment.findFirst({
    where: { ...forOrganization(organizationId), number: { startsWith: prefix } },
    orderBy: { number: "desc" },
    select: { number: true },
  });
  const current = last?.number.slice(prefix.length) ?? "0000";
  const seq = Number.parseInt(current, 10);
  const next = Number.isInteger(seq) ? seq + 1 : 1;
  return `${prefix}${String(next).padStart(4, "0")}`;
}

export async function sumRecordedPayments(
  db: PrismaClient | Prisma.TransactionClient,
  input: OrgScope & { invoiceId: string; excludePaymentId?: string },
) {
  const result = await db.payment.aggregate({
    where: {
      ...forOrganization(input.organizationId),
      invoiceId: input.invoiceId,
      status: "RECORDED",
      ...(input.excludePaymentId ? { id: { not: input.excludePaymentId } } : {}),
    },
    _sum: { amountCents: true },
  });
  return result._sum.amountCents ?? 0;
}

export async function syncInvoiceFromLedger(
  db: PrismaClient | Prisma.TransactionClient,
  input: OrgScope & { invoiceId: string },
) {
  const invoice = await db.invoice.findFirst({
    where: { id: input.invoiceId, ...forOrganization(input.organizationId), deletedAt: null },
  });
  if (!invoice) throw new NotFoundError("Invoice not found.");
  if (invoice.status === "DRAFT" || invoice.status === "VOID") {
    return invoice;
  }

  const paidCents = await sumRecordedPayments(db, input);
  const status = derivedPayableStatus(invoice.totalCents, paidCents);
  const paidAt = status === "PAID" ? (invoice.paidAt ?? new Date()) : null;

  return db.invoice.update({
    where: { id: invoice.id },
    data: { paidCents, status, paidAt },
  });
}

export async function listPayments(
  db: PrismaClient,
  input: OrgScope & {
    q?: string;
    status?: "all" | PaymentStatus;
    sort?: PaymentSort;
    dir?: "asc" | "desc";
    page?: number;
    invoiceId?: string;
    clientId?: string;
  },
) {
  const page = input.page ?? 1;
  const q = input.q?.trim() ?? "";
  const where: Prisma.PaymentWhereInput = {
    ...forOrganization(input.organizationId),
    ...(input.invoiceId ? { invoiceId: input.invoiceId } : {}),
    ...(input.clientId ? { clientId: input.clientId } : {}),
    ...(input.status && input.status !== "all" ? { status: input.status } : {}),
  };

  if (q) {
    where.AND = [
      {
        OR: [
          { number: containsInsensitive(q) },
          { reference: containsInsensitive(q) },
          { notes: containsInsensitive(q) },
          { invoice: { number: containsInsensitive(q) } },
          { client: { name: containsInsensitive(q) } },
          { client: { company: containsInsensitive(q) } },
        ],
      },
    ];
  }

  const orderBy: Prisma.PaymentOrderByWithRelationInput =
    input.sort === "amount"
      ? { amountCents: input.dir ?? "desc" }
      : input.sort === "number"
        ? { number: input.dir ?? "desc" }
        : { receivedAt: input.dir ?? "desc" };

  const [total, items] = await Promise.all([
    db.payment.count({ where }),
    db.payment.findMany({
      where,
      include: publicSelect,
      orderBy,
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
    }),
  ]);

  return {
    items: items.map((item) => toPublicPayment(item)),
    total,
    page,
    pageCount: Math.max(1, Math.ceil(total / PAGE_SIZE)),
  };
}

export async function getPaymentForOrg(db: PrismaClient, input: OrgScope & { paymentId: string }) {
  return db.payment.findFirst({
    where: paymentScope(input.organizationId, input.paymentId),
    include: publicSelect,
  });
}

export async function listPaymentActivity(
  db: PrismaClient,
  input: OrgScope & { paymentId: string },
) {
  return db.auditLog.findMany({
    where: {
      ...forOrganization(input.organizationId),
      entityType: "payment",
      entityId: input.paymentId,
    },
    include: { actor: { select: { name: true } } },
    orderBy: { createdAt: "desc" },
    take: 50,
  });
}

export async function listPayableInvoicesForSelect(db: PrismaClient, input: OrgScope) {
  return db.invoice.findMany({
    where: {
      ...forOrganization(input.organizationId),
      deletedAt: null,
      status: { in: ["ISSUED", "PARTIALLY_PAID"] },
    },
    orderBy: { updatedAt: "desc" },
    take: 200,
    select: {
      id: true,
      number: true,
      currency: true,
      totalCents: true,
      paidCents: true,
      client: { select: { name: true } },
    },
  });
}

export async function recordPayment(
  db: PrismaClient,
  input: OrgScope & {
    actorUserId: string;
    actorName: string;
    organizationName: string;
    data: PaymentInput;
  },
) {
  const invoice = await getInvoiceDetailForOrg(db, {
    organizationId: input.organizationId,
    invoiceId: input.data.invoiceId,
  });
  if (!invoice) throw new NotFoundError("Invoice not found.");
  if (invoice.status === "DRAFT") {
    throw new ConflictError("Draft invoices cannot receive payments.");
  }
  if (invoice.status === "VOID") {
    throw new ConflictError("Void invoices cannot receive payments.");
  }
  if (invoice.status !== "ISSUED" && invoice.status !== "PARTIALLY_PAID") {
    throw new ConflictError("This invoice cannot receive payments.");
  }

  if (input.data.currency && input.data.currency !== invoice.currency) {
    throw new ConflictError("Payment currency must match the invoice.");
  }

  try {
    const payment = await db.$transaction(async (tx) => {
      const locked = await lockInvoiceRow(tx, {
        id: invoice.id,
        organizationId: input.organizationId,
      });
      if (!locked) throw new NotFoundError("Invoice not found.");

      const live = await tx.invoice.findFirst({
        where: { id: invoice.id, ...forOrganization(input.organizationId), deletedAt: null },
      });
      if (!live) throw new NotFoundError("Invoice not found.");
      if (live.status === "DRAFT") {
        throw new ConflictError("Draft invoices cannot receive payments.");
      }
      if (live.status === "VOID") {
        throw new ConflictError("Void invoices cannot receive payments.");
      }
      if (live.status !== "ISSUED" && live.status !== "PARTIALLY_PAID") {
        throw new ConflictError("This invoice cannot receive payments.");
      }

      const paidCents = await sumRecordedPayments(tx, {
        organizationId: input.organizationId,
        invoiceId: invoice.id,
      });
      const remaining = outstandingCents(live.totalCents, paidCents);
      try {
        assertRecordableAmount(input.data.amount, remaining);
      } catch (error) {
        throw new ConflictError(error instanceof Error ? error.message : "Unable to record this payment.");
      }

      const number = await nextPaymentNumber(tx, input.organizationId);
      const balanceAfterCents = outstandingCents(live.totalCents, paidCents + input.data.amount);
      const created = await tx.payment.create({
        data: {
          organizationId: input.organizationId,
          invoiceId: invoice.id,
          clientId: invoice.clientId,
          number,
          status: "RECORDED",
          amountCents: input.data.amount,
          currency: live.currency,
          method: input.data.method,
          receivedAt: input.data.receivedAt,
          reference: input.data.reference ?? null,
          notes: input.data.notes ?? null,
          recordedById: input.actorUserId,
          organizationName: input.organizationName,
          clientName: invoice.client.name,
          clientCompany: invoice.client.company,
          invoiceNumber: live.number,
          invoiceTotalCents: live.totalCents,
          invoiceVersion: live.currentVersion,
          recordedByName: input.actorName,
          balanceAfterCents,
        },
      });
      await syncInvoiceFromLedger(tx, {
        organizationId: input.organizationId,
        invoiceId: invoice.id,
      });
      return created;
    });

    await writeAuditLog(
      {
        organizationId: input.organizationId,
        actorUserId: input.actorUserId,
        action: "payment.recorded",
        entityType: "payment",
        entityId: payment.id,
        metadata: { number: payment.number, invoiceId: invoice.id, amountCents: input.data.amount },
      },
      db,
    );
    await writeAuditLog(
      {
        organizationId: input.organizationId,
        actorUserId: input.actorUserId,
        action: "invoice.payment_recorded",
        entityType: "invoice",
        entityId: invoice.id,
        metadata: {
          paymentId: payment.id,
          number: payment.number,
          amountCents: input.data.amount,
          currency: invoice.currency,
        },
      },
      db,
    );
    await notifyPaymentRecorded(db, {
      organizationId: input.organizationId,
      organizationName: input.organizationName,
      paymentId: payment.id,
      number: payment.number,
      amountCents: input.data.amount,
      currency: invoice.currency,
      invoiceId: invoice.id,
      clientName: invoice.client.name,
      clientEmail: invoice.client.email,
    });

    const detail = await getPaymentForOrg(db, {
      organizationId: input.organizationId,
      paymentId: payment.id,
    });
    if (!detail) throw new NotFoundError("Payment not found.");
    return detail;
  } catch (error) {
    if (isUniqueNumber(error)) {
      throw new ConflictError("That payment number is already in use.");
    }
    throw error;
  }
}

export async function reversePayment(
  db: PrismaClient,
  input: OrgScope & { actorUserId: string; paymentId: string; reason?: string },
) {
  const existing = await getPaymentForOrg(db, input);
  if (!existing) throw new NotFoundError("Payment not found.");
  if (existing.status !== "RECORDED") {
    throw new ConflictError("Only recorded payments can be reversed.");
  }

  const invoice = await getInvoiceDetailForOrg(db, {
    organizationId: input.organizationId,
    invoiceId: existing.invoiceId,
  });
  if (!invoice) throw new NotFoundError("Invoice not found.");
  if (invoice.status === "VOID") {
    throw new ConflictError("Void invoices cannot be changed.");
  }

  await db.$transaction(async (tx) => {
    const locked = await lockInvoiceRow(tx, {
      id: existing.invoiceId,
      organizationId: input.organizationId,
    });
    if (!locked) throw new NotFoundError("Invoice not found.");

    const livePayment = await tx.payment.findFirst({
      where: paymentScope(input.organizationId, existing.id),
    });
    if (!livePayment) throw new NotFoundError("Payment not found.");
    if (livePayment.status !== "RECORDED") {
      throw new ConflictError("Only recorded payments can be reversed.");
    }

    await tx.payment.update({
      where: { id: existing.id },
      data: {
        status: "REVERSED",
        reversedAt: new Date(),
        reversalReason: input.reason ?? null,
      },
    });
    await syncInvoiceFromLedger(tx, {
      organizationId: input.organizationId,
      invoiceId: existing.invoiceId,
    });
  });

  await writeAuditLog(
    {
      organizationId: input.organizationId,
      actorUserId: input.actorUserId,
      action: "payment.reversed",
      entityType: "payment",
      entityId: existing.id,
      metadata: { number: existing.number, invoiceId: existing.invoiceId },
    },
    db,
  );
  await writeAuditLog(
    {
      organizationId: input.organizationId,
      actorUserId: input.actorUserId,
      action: "invoice.payment_reversed",
      entityType: "invoice",
      entityId: existing.invoiceId,
      metadata: { paymentId: existing.id, number: existing.number },
    },
    db,
  );
  await notifyPaymentReversed(db, {
    organizationId: input.organizationId,
    paymentId: existing.id,
    number: existing.number,
    invoiceId: existing.invoiceId,
    clientName: existing.client?.name,
  });

  return getPaymentForOrg(db, input);
}

export async function getPaymentReceiptForPdf(
  db: PrismaClient,
  input: OrgScope & { paymentId: string },
) {
  const payment = await getPaymentForOrg(db, input);
  if (!payment) return null;
  return {
    payment,
    snapshot: receiptFromPayment({
      paymentId: payment.id,
      number: payment.number,
      status: payment.status,
      amountCents: payment.amountCents,
      currency: payment.currency,
      method: payment.method,
      receivedAt: payment.receivedAt,
      reference: payment.reference,
      notes: payment.notes,
      organizationName: payment.organizationName,
      clientName: payment.clientName,
      clientCompany: payment.clientCompany,
      invoiceId: payment.invoiceId,
      invoiceNumber: payment.invoiceNumber,
      invoiceTotalCents: payment.invoiceTotalCents,
      invoiceVersion: payment.invoiceVersion,
      recordedByName: payment.recordedByName,
      balanceAfterCents: payment.balanceAfterCents,
      reversedAt: payment.reversedAt,
      reversalReason: payment.reversalReason,
      createdAt: payment.createdAt,
    }),
  };
}
