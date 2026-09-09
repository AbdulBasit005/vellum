import type { PrismaClient } from "@prisma/client";
import { startOfUtcDay } from "@/features/invoices/status";
import { enqueueNotificationJob } from "@/features/notifications/enqueue";
import {
  CONTRACT_EXPIRING_WINDOW_DAYS,
  SIGNING_EXPIRING_WINDOW_HOURS,
} from "@/features/notifications/kinds";
import { scheduleNotificationProcessing } from "@/features/notifications/schedule";

export async function enqueueDueNotificationJobs(db: PrismaClient, now = new Date()) {
  await Promise.all([
    enqueueOverdueInvoices(db, now),
    enqueueExpiringContracts(db, now),
    enqueueExpiringSigningRequests(db, now),
  ]);
  scheduleNotificationProcessing();
}

async function enqueueOverdueInvoices(db: PrismaClient, now: Date) {
  const cutoff = startOfUtcDay(now);
  const invoices = await db.invoice.findMany({
    where: {
      deletedAt: null,
      status: { in: ["ISSUED", "PARTIALLY_PAID"] },
      dueAt: { lt: cutoff },
    },
    include: {
      client: { select: { name: true, email: true } },
      organization: { select: { name: true } },
    },
    take: 200,
  });

  for (const invoice of invoices) {
    if ((invoice.paidCents ?? 0) >= invoice.totalCents) continue;
    const dueKey = invoice.dueAt ? invoice.dueAt.toISOString().slice(0, 10) : "none";
    await enqueueNotificationJob(db, {
      organizationId: invoice.organizationId,
      kind: "invoice.overdue",
      entityType: "invoice",
      entityId: invoice.id,
      idempotencyKey: `invoice.overdue:${invoice.id}:${dueKey}`,
      payload: {
        number: invoice.number,
        totalCents: invoice.totalCents,
        dueAt: invoice.dueAt?.toISOString(),
        href: `/invoices/${invoice.id}`,
        clientName: invoice.client.name,
        organizationName: invoice.organization.name,
      },
      portal: invoice.client.email
        ? { email: invoice.client.email, name: invoice.client.name }
        : null,
    });
  }
}

async function enqueueExpiringContracts(db: PrismaClient, now: Date) {
  const start = startOfUtcDay(now);
  const end = new Date(start.getTime() + CONTRACT_EXPIRING_WINDOW_DAYS * 24 * 60 * 60 * 1000);
  const contracts = await db.contract.findMany({
    where: {
      deletedAt: null,
      status: "ACTIVE",
      endDate: { gte: start, lte: end },
    },
    include: {
      client: { select: { name: true, email: true } },
      organization: { select: { name: true } },
    },
    take: 200,
  });

  for (const contract of contracts) {
    const endKey = contract.endDate ? contract.endDate.toISOString().slice(0, 10) : "none";
    await enqueueNotificationJob(db, {
      organizationId: contract.organizationId,
      kind: "contract.expiring",
      entityType: "contract",
      entityId: contract.id,
      idempotencyKey: `contract.expiring:${contract.id}:${endKey}`,
      payload: {
        title: contract.title,
        version: contract.currentVersion,
        endDate: contract.endDate?.toISOString(),
        href: `/contracts/${contract.id}`,
        clientName: contract.client?.name,
        organizationName: contract.organization.name,
      },
      portal: contract.client?.email
        ? { email: contract.client.email, name: contract.client.name }
        : null,
    });
  }
}

async function enqueueExpiringSigningRequests(db: PrismaClient, now: Date) {
  const horizon = new Date(now.getTime() + SIGNING_EXPIRING_WINDOW_HOURS * 60 * 60 * 1000);
  const requests = await db.signingRequest.findMany({
    where: {
      status: { in: ["SENT", "VIEWED", "ACCEPTED"] },
      expiresAt: { gt: now, lte: horizon },
    },
    include: {
      contract: { select: { title: true, currentVersion: true } },
      organization: { select: { name: true } },
    },
    take: 200,
  });

  for (const request of requests) {
    const expiresKey = request.expiresAt.toISOString().slice(0, 10);
    await enqueueNotificationJob(db, {
      organizationId: request.organizationId,
      kind: "signing_request.expiring",
      entityType: "contract",
      entityId: request.contractId,
      idempotencyKey: `signing_request.expiring:${request.id}:${expiresKey}`,
      payload: {
        title: request.contract.title,
        version: request.contract.currentVersion,
        expiresAt: request.expiresAt.toISOString(),
        href: `/contracts/${request.contractId}`,
        organizationName: request.organization.name,
      },
      portal: { email: request.signerEmail, name: request.signerName },
    });
  }
}
