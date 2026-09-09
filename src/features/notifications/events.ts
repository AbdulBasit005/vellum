import type { PrismaClient } from "@prisma/client";
import { dispatchNotification } from "@/features/notifications/enqueue";

async function organizationNameFor(db: PrismaClient, organizationId: string) {
  const org = await db.organization.findUnique({
    where: { id: organizationId },
    select: { name: true },
  });
  return org?.name ?? "Your organization";
}

async function portalForClient(
  db: PrismaClient,
  organizationId: string,
  clientId: string | null | undefined,
) {
  if (!clientId) return null;
  const client = await db.client.findFirst({
    where: { id: clientId, organizationId, deletedAt: null },
    select: { email: true, name: true },
  });
  if (!client?.email) return null;
  return { email: client.email, name: client.name };
}

export async function notifyContractIssued(
  db: PrismaClient,
  input: {
    organizationId: string;
    contractId: string;
    title: string;
    version: number;
    clientId?: string | null;
    clientName?: string | null;
  },
) {
  const [organizationName, portal] = await Promise.all([
    organizationNameFor(db, input.organizationId),
    portalForClient(db, input.organizationId, input.clientId),
  ]);
  await dispatchNotification(db, {
    organizationId: input.organizationId,
    kind: "contract.issued",
    entityType: "contract",
    entityId: input.contractId,
    idempotencyKey: `contract.issued:${input.contractId}:${input.version}`,
    payload: {
      title: input.title,
      version: input.version,
      href: `/contracts/${input.contractId}`,
      clientName: input.clientName ?? portal?.name,
      organizationName,
    },
    portal,
  });
}

export async function notifyContractViewed(
  db: PrismaClient,
  input: {
    organizationId: string;
    contractId: string;
    requestId: string;
    title: string;
    version: number;
    clientName?: string;
    organizationName: string;
  },
) {
  await dispatchNotification(db, {
    organizationId: input.organizationId,
    kind: "contract.viewed",
    entityType: "contract",
    entityId: input.contractId,
    idempotencyKey: `contract.viewed:${input.requestId}`,
    payload: {
      title: input.title,
      version: input.version,
      href: `/contracts/${input.contractId}`,
      clientName: input.clientName,
      organizationName: input.organizationName,
    },
  });
}

export async function notifyContractDeclined(
  db: PrismaClient,
  input: {
    organizationId: string;
    contractId: string;
    requestId: string;
    title: string;
    version: number;
    clientName?: string;
    organizationName: string;
  },
) {
  await dispatchNotification(db, {
    organizationId: input.organizationId,
    kind: "contract.declined",
    entityType: "contract",
    entityId: input.contractId,
    idempotencyKey: `contract.declined:${input.requestId}`,
    payload: {
      title: input.title,
      version: input.version,
      href: `/contracts/${input.contractId}`,
      clientName: input.clientName,
      organizationName: input.organizationName,
    },
  });
}

export async function notifyContractSigned(
  db: PrismaClient,
  input: {
    organizationId: string;
    contractId: string;
    requestId: string;
    title: string;
    version: number;
    clientName?: string;
    organizationName: string;
    signerEmail: string;
    signerName: string;
  },
) {
  await dispatchNotification(db, {
    organizationId: input.organizationId,
    kind: "contract.signed",
    entityType: "contract",
    entityId: input.contractId,
    idempotencyKey: `contract.signed:${input.requestId}`,
    payload: {
      title: input.title,
      version: input.version,
      href: `/contracts/${input.contractId}`,
      clientName: input.clientName,
      organizationName: input.organizationName,
    },
    portal: { email: input.signerEmail, name: input.signerName },
  });
}

export async function notifyInvoiceIssued(
  db: PrismaClient,
  input: {
    organizationId: string;
    organizationName: string;
    invoiceId: string;
    number: string;
    version: number;
    totalCents: number;
    currency: string;
    dueAt?: Date | null;
    clientName: string;
    clientEmail?: string | null;
  },
) {
  await dispatchNotification(db, {
    organizationId: input.organizationId,
    kind: "invoice.issued",
    entityType: "invoice",
    entityId: input.invoiceId,
    idempotencyKey: `invoice.issued:${input.invoiceId}:${input.version}`,
    payload: {
      number: input.number,
      version: input.version,
      totalCents: input.totalCents,
      currency: input.currency,
      dueAt: input.dueAt?.toISOString(),
      href: `/invoices/${input.invoiceId}`,
      clientName: input.clientName,
      organizationName: input.organizationName,
    },
    portal: input.clientEmail ? { email: input.clientEmail, name: input.clientName } : null,
  });
}

export async function notifyPaymentRecorded(
  db: PrismaClient,
  input: {
    organizationId: string;
    organizationName: string;
    paymentId: string;
    number: string;
    amountCents: number;
    currency: string;
    invoiceId: string;
    clientName: string;
    clientEmail?: string | null;
  },
) {
  await dispatchNotification(db, {
    organizationId: input.organizationId,
    kind: "payment.recorded",
    entityType: "payment",
    entityId: input.paymentId,
    idempotencyKey: `payment.recorded:${input.paymentId}`,
    payload: {
      number: input.number,
      amountCents: input.amountCents,
      currency: input.currency,
      href: `/payments/${input.paymentId}`,
      clientName: input.clientName,
      organizationName: input.organizationName,
    },
    portal: input.clientEmail ? { email: input.clientEmail, name: input.clientName } : null,
  });
}

export async function notifyPaymentReversed(
  db: PrismaClient,
  input: {
    organizationId: string;
    organizationName?: string;
    paymentId: string;
    number: string;
    invoiceId: string;
    clientName?: string;
  },
) {
  await dispatchNotification(db, {
    organizationId: input.organizationId,
    kind: "payment.reversed",
    entityType: "payment",
    entityId: input.paymentId,
    idempotencyKey: `payment.reversed:${input.paymentId}`,
    payload: {
      number: input.number,
      href: `/payments/${input.paymentId}`,
      clientName: input.clientName,
      organizationName: input.organizationName,
    },
  });
}
