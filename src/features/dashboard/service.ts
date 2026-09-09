import type { PrismaClient } from "@prisma/client";
import {
  listOrganizationActivity,
  toPublicActivity,
} from "@/features/activity/service";
import { startOfUtcDay } from "@/features/invoices/status";
import {
  CONTRACT_ATTENTION_DAYS,
  CONTRACT_EXPIRING_WINDOW_DAYS,
  expiringWindow,
  monthBoundsUtc,
} from "@/features/dashboard/windows";
import { hasPermission, type Role } from "@/lib/permissions";
import { forOrganization } from "@/server/tenant";

const OPEN_SIGNING_STATUSES = ["SENT", "VIEWED", "ACCEPTED"] as const;
const OUTSTANDING_INVOICE_STATUSES = ["ISSUED", "PARTIALLY_PAID"] as const;
const RECENT_ACTIVITY_TAKE = 8;
const RECENT_PAYMENTS_DAYS = 7;

export type DashboardMetric = {
  key: string;
  label: string;
  value: number;
  href: string;
  format: "count" | "money";
  currency?: string;
};

export type DashboardAttentionItem = {
  key: string;
  label: string;
  count: number;
  href: string;
};

export type DashboardBucket = {
  key: string;
  label: string;
  count: number;
  href: string;
};

/** Per-currency money. Never convert or sum across currencies. */
export type DashboardCurrencyMoney = {
  currency: string;
  /** Recorded payments received this UTC month. */
  earnedThisMonthCents: number;
  /** Open invoice balance (total − paid) still expected. */
  outstandingCents: number;
  /** Issued invoices total this UTC month. */
  invoicedThisMonthCents: number;
};

export type DashboardSnapshot = {
  metrics: DashboardMetric[];
  moneyByCurrency: DashboardCurrencyMoney[];
  attention: DashboardAttentionItem[];
  contractBuckets: DashboardBucket[];
  financeBuckets: DashboardBucket[];
  recentActivity: ReturnType<typeof toPublicActivity>[];
  canReadActivity: boolean;
  empty: boolean;
};

export async function getDashboardSnapshot(
  db: PrismaClient,
  input: {
    organizationId: string;
    role: Role;
    now?: Date;
  },
): Promise<DashboardSnapshot> {
  const now = input.now ?? new Date();
  const org = forOrganization(input.organizationId);
  const canClients = hasPermission(input.role, "clients:read");
  const canContracts = hasPermission(input.role, "contracts:read");
  const canInvoices = hasPermission(input.role, "invoices:read");
  const canPayments = hasPermission(input.role, "payments:read");
  const canActivity = hasPermission(input.role, "audit:read");

  const organization = await db.organization.findUnique({
    where: { id: input.organizationId },
    select: { defaultCurrency: true },
  });
  const orgCurrency = organization?.defaultCurrency || "USD";

  const month = monthBoundsUtc(now);
  const expiring = expiringWindow(now, CONTRACT_EXPIRING_WINDOW_DAYS);
  const attentionExpiring = expiringWindow(now, CONTRACT_ATTENTION_DAYS);
  const overdueCutoff = startOfUtcDay(now);
  const recentPaymentsSince = new Date(now.getTime() - RECENT_PAYMENTS_DAYS * 24 * 60 * 60 * 1000);

  const [
    totalClients,
    activeContracts,
    draftContracts,
    awaitingSignatureContracts,
    expiringSoonContracts,
    attentionExpiringContracts,
    outstandingInvoices,
    overdueInvoices,
    issuedInvoices,
    partiallyPaidInvoices,
    paidInvoices,
    paymentsByCurrency,
    invoicedByCurrency,
    outstandingInvoiceRows,
    recentPaymentsCount,
    recentActivity,
  ] = await Promise.all([
    canClients
      ? db.client.count({ where: { ...org, deletedAt: null, status: "ACTIVE" } })
      : Promise.resolve(0),
    canContracts
      ? db.contract.count({ where: { ...org, deletedAt: null, status: "ACTIVE" } })
      : Promise.resolve(0),
    canContracts
      ? db.contract.count({ where: { ...org, deletedAt: null, status: "DRAFT" } })
      : Promise.resolve(0),
    canContracts
      ? countDistinctContractsAwaitingSignature(db, input.organizationId)
      : Promise.resolve(0),
    canContracts
      ? db.contract.count({
          where: {
            ...org,
            deletedAt: null,
            status: "ACTIVE",
            endDate: { gte: expiring.start, lte: expiring.end },
          },
        })
      : Promise.resolve(0),
    canContracts
      ? db.contract.count({
          where: {
            ...org,
            deletedAt: null,
            status: "ACTIVE",
            endDate: { gte: attentionExpiring.start, lte: attentionExpiring.end },
          },
        })
      : Promise.resolve(0),
    canInvoices
      ? db.invoice.count({
          where: {
            ...org,
            deletedAt: null,
            status: { in: [...OUTSTANDING_INVOICE_STATUSES] },
          },
        })
      : Promise.resolve(0),
    canInvoices
      ? db.invoice.count({
          where: {
            ...org,
            deletedAt: null,
            status: "ISSUED",
            dueAt: { lt: overdueCutoff },
          },
        })
      : Promise.resolve(0),
    canInvoices
      ? db.invoice.count({ where: { ...org, deletedAt: null, status: "ISSUED" } })
      : Promise.resolve(0),
    canInvoices
      ? db.invoice.count({
          where: { ...org, deletedAt: null, status: "PARTIALLY_PAID" },
        })
      : Promise.resolve(0),
    canInvoices
      ? db.invoice.count({ where: { ...org, deletedAt: null, status: "PAID" } })
      : Promise.resolve(0),
    canPayments
      ? db.payment.groupBy({
          by: ["currency"],
          where: {
            ...org,
            status: "RECORDED",
            receivedAt: { gte: month.start, lt: month.end },
          },
          _sum: { amountCents: true },
        })
      : Promise.resolve([]),
    canInvoices
      ? db.invoice.groupBy({
          by: ["currency"],
          where: {
            ...org,
            deletedAt: null,
            status: { notIn: ["DRAFT", "VOID"] },
            issuedAt: { gte: month.start, lt: month.end },
          },
          _sum: { totalCents: true },
        })
      : Promise.resolve([]),
    canInvoices
      ? db.invoice.findMany({
          where: {
            ...org,
            deletedAt: null,
            status: { in: [...OUTSTANDING_INVOICE_STATUSES] },
          },
          select: { currency: true, totalCents: true, paidCents: true },
        })
      : Promise.resolve([]),
    canPayments
      ? db.payment.count({
          where: {
            ...org,
            status: "RECORDED",
            receivedAt: { gte: recentPaymentsSince },
          },
        })
      : Promise.resolve(0),
    canActivity
      ? listOrganizationActivity(db, {
          organizationId: input.organizationId,
          take: RECENT_ACTIVITY_TAKE,
        })
      : Promise.resolve({ items: [], nextCursor: null }),
  ]);

  const moneyByCurrency = buildMoneyByCurrency({
    orgCurrency,
    paymentsByCurrency,
    invoicedByCurrency,
    outstandingInvoiceRows,
  });

  const metrics: DashboardMetric[] = [];
  if (canClients) {
    metrics.push({
      key: "clients",
      label: "Total clients",
      value: totalClients,
      href: "/clients",
      format: "count",
    });
  }
  if (canContracts) {
    metrics.push(
      {
        key: "active-contracts",
        label: "Active contracts",
        value: activeContracts,
        href: "/contracts?status=ACTIVE",
        format: "count",
      },
      {
        key: "awaiting-signature",
        label: "Awaiting signature",
        value: awaitingSignatureContracts,
        href: "/contracts?status=ACTIVE",
        format: "count",
      },
      {
        key: "expiring-soon",
        label: "Expiring soon",
        value: expiringSoonContracts,
        href: "/contracts?status=ACTIVE",
        format: "count",
      },
    );
  }
  if (canInvoices) {
    metrics.push(
      {
        key: "outstanding-invoices",
        label: "Outstanding invoices",
        value: outstandingInvoices,
        href: "/invoices?status=ISSUED",
        format: "count",
      },
      {
        key: "overdue-invoices",
        label: "Overdue invoices",
        value: overdueInvoices,
        href: "/invoices?status=OVERDUE",
        format: "count",
      },
    );
  }

  const attention: DashboardAttentionItem[] = [];
  if (canContracts && awaitingSignatureContracts > 0) {
    attention.push({
      key: "awaiting-signature",
      label:
        awaitingSignatureContracts === 1
          ? "1 contract awaiting signature"
          : `${awaitingSignatureContracts} contracts awaiting signature`,
      count: awaitingSignatureContracts,
      href: "/contracts?status=ACTIVE",
    });
  }
  if (canInvoices && overdueInvoices > 0) {
    attention.push({
      key: "overdue",
      label: overdueInvoices === 1 ? "1 invoice overdue" : `${overdueInvoices} invoices overdue`,
      count: overdueInvoices,
      href: "/invoices?status=OVERDUE",
    });
  }
  if (canContracts && attentionExpiringContracts > 0) {
    attention.push({
      key: "expiring",
      label:
        attentionExpiringContracts === 1
          ? `1 contract expires within ${CONTRACT_ATTENTION_DAYS} days`
          : `${attentionExpiringContracts} contracts expire within ${CONTRACT_ATTENTION_DAYS} days`,
      count: attentionExpiringContracts,
      href: "/contracts?status=ACTIVE",
    });
  }
  if (canPayments && recentPaymentsCount > 0) {
    attention.push({
      key: "recent-payments",
      label:
        recentPaymentsCount === 1
          ? "1 payment recently recorded"
          : `${recentPaymentsCount} payments recently recorded`,
      count: recentPaymentsCount,
      href: "/payments",
    });
  }

  const contractBuckets: DashboardBucket[] = canContracts
    ? [
        { key: "drafts", label: "Drafts", count: draftContracts, href: "/contracts?status=DRAFT" },
        {
          key: "awaiting",
          label: "Awaiting signature",
          count: awaitingSignatureContracts,
          href: "/contracts?status=ACTIVE",
        },
        { key: "active", label: "Active", count: activeContracts, href: "/contracts?status=ACTIVE" },
        {
          key: "expiring",
          label: "Expiring soon",
          count: expiringSoonContracts,
          href: "/contracts?status=ACTIVE",
        },
      ]
    : [];

  const financeBuckets: DashboardBucket[] = canInvoices
    ? [
        { key: "issued", label: "Issued", count: issuedInvoices, href: "/invoices?status=ISSUED" },
        {
          key: "outstanding",
          label: "Outstanding",
          count: outstandingInvoices,
          href: "/invoices?status=ISSUED",
        },
        { key: "overdue", label: "Overdue", count: overdueInvoices, href: "/invoices?status=OVERDUE" },
        { key: "paid", label: "Paid", count: paidInvoices, href: "/invoices?status=PAID" },
        {
          key: "partial",
          label: "Partially paid",
          count: partiallyPaidInvoices,
          href: "/invoices?status=PARTIALLY_PAID",
        },
      ]
    : [];

  const activityItems = recentActivity.items.map(toPublicActivity);

  const empty =
    draftContracts +
      activeContracts +
      awaitingSignatureContracts +
      issuedInvoices +
      outstandingInvoices +
      paidInvoices ===
      0 && activityItems.length === 0;

  return {
    metrics,
    moneyByCurrency,
    attention,
    contractBuckets,
    financeBuckets,
    recentActivity: activityItems,
    canReadActivity: canActivity,
    empty,
  };
}

function buildMoneyByCurrency(input: {
  orgCurrency: string;
  paymentsByCurrency: Array<{ currency: string; _sum: { amountCents: number | null } }>;
  invoicedByCurrency: Array<{ currency: string; _sum: { totalCents: number | null } }>;
  outstandingInvoiceRows: Array<{ currency: string; totalCents: number; paidCents: number }>;
}): DashboardCurrencyMoney[] {
  const map = new Map<string, DashboardCurrencyMoney>();

  function row(currency: string): DashboardCurrencyMoney {
    const key = currency || "USD";
    let current = map.get(key);
    if (!current) {
      current = {
        currency: key,
        earnedThisMonthCents: 0,
        outstandingCents: 0,
        invoicedThisMonthCents: 0,
      };
      map.set(key, current);
    }
    return current;
  }

  for (const group of input.paymentsByCurrency) {
    row(group.currency).earnedThisMonthCents += group._sum.amountCents ?? 0;
  }
  for (const group of input.invoicedByCurrency) {
    row(group.currency).invoicedThisMonthCents += group._sum.totalCents ?? 0;
  }
  for (const invoice of input.outstandingInvoiceRows) {
    const outstanding = Math.max(0, invoice.totalCents - invoice.paidCents);
    if (outstanding > 0) {
      row(invoice.currency).outstandingCents += outstanding;
    }
  }

  return [...map.values()]
    .filter(
      (item) =>
        item.earnedThisMonthCents > 0 ||
        item.outstandingCents > 0 ||
        item.invoicedThisMonthCents > 0,
    )
    .sort((a, b) => {
      if (a.currency === input.orgCurrency) return -1;
      if (b.currency === input.orgCurrency) return 1;
      return a.currency.localeCompare(b.currency);
    });
}

async function countDistinctContractsAwaitingSignature(
  db: PrismaClient,
  organizationId: string,
) {
  const groups = await db.signingRequest.groupBy({
    by: ["contractId"],
    where: {
      organizationId,
      status: { in: [...OPEN_SIGNING_STATUSES] },
      contract: { deletedAt: null },
    },
  });
  return groups.length;
}
