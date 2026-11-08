import type { Prisma, PrismaClient } from "@prisma/client";
import { getClientForOrg } from "@/features/clients/service";
import { getContractForOrg } from "@/features/contracts/service";
import { calculateInvoiceTotals } from "@/features/invoices/money";
import {
  PAGE_SIZE,
  type InvoiceInput,
  type InvoiceSort,
  type InvoiceStatus,
} from "@/features/invoices/schema";
import { snapshotFromVersion } from "@/features/invoices/snapshot";
import { invoiceDisplayStatus, startOfUtcDay } from "@/features/invoices/status";
import { accountsFromIds, listBankAccountsForOrg } from "@/features/organization/bank-accounts";
import {
  bankPaymentFromInput,
  hasBankPayment,
  labeledBankPaymentFromRow,
  primaryBankFromAccounts,
  serializeBankAccounts,
  type LabeledBankPayment,
} from "@/lib/bank-payment";
import { containsInsensitive } from "@/lib/search";
import { notifyInvoiceIssued } from "@/features/notifications/events";
import { writeAuditLog } from "@/server/audit";
import { ConflictError, NotFoundError } from "@/server/errors";
import { forOrganization } from "@/server/tenant";

type OrgScope = { organizationId: string };

async function resolveInvoiceBankFields(db: PrismaClient, organizationId: string, data: InvoiceInput) {
  const orgAccounts = await listBankAccountsForOrg(db, organizationId);
  const selected = accountsFromIds(orgAccounts, data.bankAccountIds ?? []);
  const custom = labeledBankPaymentFromRow({
    label: "Custom account",
    ...bankPaymentFromInput({
      bankName: data.bankName,
      bankAccountName: data.bankAccountName,
      bankAccountNumber: data.bankAccountNumber,
      bankIban: data.bankIban,
      bankSwiftOrBic: data.bankSwiftOrBic,
    }),
  });
  const accounts: LabeledBankPayment[] = [...selected];
  if (hasBankPayment(custom) && selected.length === 0) {
    accounts.push(custom);
  } else if (hasBankPayment(custom) && data.bankAccountNumber) {
    // Only append custom when it differs from selected primary details.
    const sameAsSelected = selected.some(
      (account) =>
        account.bankAccountNumber === custom.bankAccountNumber &&
        account.bankIban === custom.bankIban,
    );
    if (!sameAsSelected) accounts.push(custom);
  }
  if (accounts.length === 0) {
    const fallback = orgAccounts.find((account) => account.isDefault) ?? orgAccounts[0];
    if (fallback) {
      accounts.push({
        label: fallback.label,
        bankName: fallback.bankName,
        bankAccountName: fallback.bankAccountName,
        bankAccountNumber: fallback.bankAccountNumber,
        bankIban: fallback.bankIban,
        bankSwiftOrBic: fallback.bankSwiftOrBic,
      });
    }
  }
  const primary = primaryBankFromAccounts(accounts);
  return {
    ...primary,
    bankAccountsJson: serializeBankAccounts(accounts),
  };
}

function invoiceScope(organizationId: string, invoiceId: string) {
  return {
    id: invoiceId,
    ...forOrganization(organizationId),
    deletedAt: null,
  };
}

function isUniqueNumber(error: unknown) {
  if (!error || typeof error !== "object" || !("code" in error)) return false;
  return error.code === "P2002";
}

export async function nextInvoiceNumber(db: PrismaClient, organizationId: string) {
  const year = new Date().getUTCFullYear();
  const prefix = `INV-${year}-`;
  const last = await db.invoice.findFirst({
    where: { ...forOrganization(organizationId), number: { startsWith: prefix } },
    orderBy: { number: "desc" },
    select: { number: true },
  });
  const current = last?.number.slice(prefix.length) ?? "0000";
  const seq = Number.parseInt(current, 10);
  const next = Number.isInteger(seq) ? seq + 1 : 1;
  return `${prefix}${String(next).padStart(4, "0")}`;
}

async function requireClient(db: PrismaClient, organizationId: string, clientId: string) {
  const client = await getClientForOrg(db, { organizationId, clientId });
  if (!client || client.status !== "ACTIVE" || client.deletedAt) {
    throw new NotFoundError("Client not found.");
  }
  return client;
}

async function optionalContract(
  db: PrismaClient,
  organizationId: string,
  clientId: string,
  contractId: string | undefined,
) {
  if (!contractId) return null;
  const contract = await getContractForOrg(db, { organizationId, contractId });
  if (!contract) {
    throw new NotFoundError("Contract not found.");
  }
  if (contract.clientId && contract.clientId !== clientId) {
    throw new ConflictError("The contract does not belong to this client.");
  }
  return contract;
}

function totalsFromInput(data: InvoiceInput) {
  return calculateInvoiceTotals({
    lines: data.lines.map((line) => ({
      description: line.description,
      quantityMilli: line.quantity,
      unitPriceCents: line.unitPrice,
    })),
    discountCents: data.discount ?? 0,
    taxBps: data.taxPercent ?? 0,
  });
}

const publicSelect = {
  client: { select: { id: true, name: true, company: true, email: true } },
  contract: { select: { id: true, title: true } },
} satisfies Prisma.InvoiceInclude;

function omitOrganizationId<T extends { organizationId?: string }>(row: T) {
  const { organizationId: _organizationId, ...rest } = row;
  void _organizationId;
  return rest;
}

export function toPublicInvoice<
  T extends {
    status: string;
    dueAt: Date | null;
    organizationId: string;
    totalCents: number;
    paidCents?: number;
    client?: { id: string; name: string; company: string | null; email?: string | null } | null;
    contract?: { id: string; title: string } | null;
    lineItems?: Array<{ organizationId: string }>;
    versions?: Array<{ organizationId: string }>;
    payments?: Array<{ organizationId: string }>;
  },
>(invoice: T, now = new Date()) {
  const { organizationId: _organizationId, lineItems, versions, payments, client, contract, ...rest } = invoice as T & {
    lineItems?: Array<{ organizationId: string }>;
    versions?: Array<{ organizationId: string }>;
    payments?: Array<{ organizationId: string }>;
    client?: T["client"];
    contract?: T["contract"];
  };
  void _organizationId;
  const paidCents = rest.paidCents ?? 0;
  return {
    ...rest,
    paidCents,
    balanceCents: Math.max(0, invoice.totalCents - paidCents),
    displayStatus: invoiceDisplayStatus(invoice, now),
    client: client ? { id: client.id, name: client.name, company: client.company } : null,
    contract: contract ? { id: contract.id, title: contract.title } : null,
    ...(lineItems ? { lineItems: lineItems.map((line) => omitOrganizationId(line)) } : {}),
    ...(versions ? { versions: versions.map((version) => omitOrganizationId(version)) } : {}),
    ...(payments ? { payments: payments.map((payment) => omitOrganizationId(payment)) } : {}),
  };
}

export async function listInvoices(
  db: PrismaClient,
  input: OrgScope & {
    q?: string;
    status?: "all" | InvoiceStatus;
    sort?: InvoiceSort;
    dir?: "asc" | "desc";
    page?: number;
    clientId?: string;
  },
) {
  const page = input.page ?? 1;
  const q = input.q?.trim() ?? "";
  const now = new Date();
  const overdueCutoff = startOfUtcDay(now);

  const where: Prisma.InvoiceWhereInput = {
    ...forOrganization(input.organizationId),
    deletedAt: null,
    ...(input.clientId ? { clientId: input.clientId } : {}),
  };

  const and: Prisma.InvoiceWhereInput[] = [];
  if (input.status === "OVERDUE") {
    and.push({ status: "ISSUED", dueAt: { lt: overdueCutoff } });
  } else if (input.status === "ISSUED") {
    and.push({ status: "ISSUED", OR: [{ dueAt: null }, { dueAt: { gte: overdueCutoff } }] });
  } else if (input.status && input.status !== "all") {
    and.push({ status: input.status });
  }
  if (q) {
    and.push({
      OR: [
        { number: containsInsensitive(q) },
        { notes: containsInsensitive(q) },
        { client: { name: containsInsensitive(q) } },
        { client: { company: containsInsensitive(q) } },
      ],
    });
  }
  if (and.length) where.AND = and;

  const orderBy: Prisma.InvoiceOrderByWithRelationInput =
    input.sort === "number"
      ? { number: input.dir ?? "desc" }
      : input.sort === "total"
        ? { totalCents: input.dir ?? "desc" }
        : input.sort === "due"
          ? { dueAt: input.dir ?? "desc" }
          : { updatedAt: input.dir ?? "desc" };

  const [total, items] = await Promise.all([
    db.invoice.count({ where }),
    db.invoice.findMany({
      where,
      include: publicSelect,
      orderBy,
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
    }),
  ]);

  return {
    items: items.map((item) => toPublicInvoice(item, now)),
    total,
    page,
    pageCount: Math.max(1, Math.ceil(total / PAGE_SIZE)),
  };
}

export async function getInvoiceForOrg(db: PrismaClient, input: OrgScope & { invoiceId: string }) {
  return db.invoice.findFirst({
    where: invoiceScope(input.organizationId, input.invoiceId),
    include: publicSelect,
  });
}

export async function getInvoiceDetailForOrg(db: PrismaClient, input: OrgScope & { invoiceId: string }) {
  return db.invoice.findFirst({
    where: invoiceScope(input.organizationId, input.invoiceId),
    include: {
      ...publicSelect,
      lineItems: { orderBy: { sortOrder: "asc" } },
      versions: { orderBy: { version: "desc" } },
      payments: { orderBy: [{ receivedAt: "desc" }, { createdAt: "desc" }] },
    },
  });
}

export async function listInvoiceActivity(
  db: PrismaClient,
  input: OrgScope & { invoiceId: string },
) {
  return db.auditLog.findMany({
    where: {
      ...forOrganization(input.organizationId),
      entityType: "invoice",
      entityId: input.invoiceId,
    },
    include: { actor: { select: { name: true } } },
    orderBy: { createdAt: "desc" },
    take: 50,
  });
}

export async function listContractsForInvoiceSelect(
  db: PrismaClient,
  input: OrgScope,
) {
  return db.contract.findMany({
    where: { ...forOrganization(input.organizationId), deletedAt: null },
    orderBy: { updatedAt: "desc" },
    take: 200,
    select: { id: true, title: true, clientId: true, status: true },
  });
}

export async function createInvoice(
  db: PrismaClient,
  input: OrgScope & { actorUserId: string; organizationName: string; data: InvoiceInput },
) {
  const client = await requireClient(db, input.organizationId, input.data.clientId);
  const contract = await optionalContract(
    db,
    input.organizationId,
    client.id,
    input.data.contractId,
  );
  const totals = totalsFromInput(input.data);
  const number = input.data.number ?? (await nextInvoiceNumber(db, input.organizationId));
  const bank = await resolveInvoiceBankFields(db, input.organizationId, input.data);

  try {
    const invoice = await db.$transaction(async (tx) => {
      const created = await tx.invoice.create({
        data: {
          organizationId: input.organizationId,
          clientId: client.id,
          contractId: contract?.id ?? null,
          number,
          status: "DRAFT",
          currentVersion: 1,
          currency: input.data.currency ?? "USD",
          subtotalCents: totals.subtotalCents,
          discountCents: totals.discountCents,
          taxBps: totals.taxBps,
          taxLabel: input.data.taxLabel ?? null,
          taxCents: totals.taxCents,
          totalCents: totals.totalCents,
          notes: input.data.notes ?? null,
          paymentTerms: input.data.paymentTerms ?? null,
          bankName: bank.bankName,
          bankAccountName: bank.bankAccountName,
          bankAccountNumber: bank.bankAccountNumber,
          bankIban: bank.bankIban,
          bankSwiftOrBic: bank.bankSwiftOrBic,
          bankAccountsJson: bank.bankAccountsJson,
          dueAt: input.data.dueAt ?? null,
        },
      });
      await tx.invoiceLineItem.createMany({
        data: totals.lines.map((line, index) => ({
          organizationId: input.organizationId,
          invoiceId: created.id,
          description: line.description,
          quantityMilli: line.quantityMilli,
          unitPriceCents: line.unitPriceCents,
          lineCents: line.lineCents,
          sortOrder: index,
        })),
      });
      return created;
    });

    await writeAuditLog(
      {
        organizationId: input.organizationId,
        actorUserId: input.actorUserId,
        action: "invoice.created",
        entityType: "invoice",
        entityId: invoice.id,
        metadata: { number, totalCents: totals.totalCents },
      },
      db,
    );

    const detail = await getInvoiceDetailForOrg(db, {
      organizationId: input.organizationId,
      invoiceId: invoice.id,
    });
    if (!detail) throw new NotFoundError("Invoice not found.");
    return detail;
  } catch (error) {
    if (isUniqueNumber(error)) {
      throw new ConflictError("That invoice number is already in use.");
    }
    throw error;
  }
}

export async function updateDraftInvoice(
  db: PrismaClient,
  input: OrgScope & { actorUserId: string; invoiceId: string; data: InvoiceInput },
) {
  const existing = await getInvoiceDetailForOrg(db, input);
  if (!existing) throw new NotFoundError("Invoice not found.");
  if (existing.status !== "DRAFT") {
    throw new ConflictError("Only draft invoices can be edited.", "INVOICE_IMMUTABLE");
  }

  const client = await requireClient(db, input.organizationId, input.data.clientId);
  const contract = await optionalContract(db, input.organizationId, client.id, input.data.contractId);
  const totals = totalsFromInput(input.data);
  const number = input.data.number ?? existing.number;
  const bank = await resolveInvoiceBankFields(db, input.organizationId, input.data);

  try {
    await db.$transaction(async (tx) => {
      const claimed = await tx.invoice.updateMany({
        where: {
          id: existing.id,
          organizationId: input.organizationId,
          status: "DRAFT",
          deletedAt: null,
        },
        data: {
          clientId: client.id,
          contractId: contract?.id ?? null,
          number,
          currency: input.data.currency ?? existing.currency,
          subtotalCents: totals.subtotalCents,
          discountCents: totals.discountCents,
          taxBps: totals.taxBps,
          taxLabel: input.data.taxLabel ?? null,
          taxCents: totals.taxCents,
          totalCents: totals.totalCents,
          notes: input.data.notes ?? null,
          paymentTerms: input.data.paymentTerms ?? null,
          bankName: bank.bankName,
          bankAccountName: bank.bankAccountName,
          bankAccountNumber: bank.bankAccountNumber,
          bankIban: bank.bankIban,
          bankSwiftOrBic: bank.bankSwiftOrBic,
          bankAccountsJson: bank.bankAccountsJson,
          dueAt: input.data.dueAt ?? null,
        },
      });
      if (claimed.count !== 1) {
        throw new ConflictError("Only draft invoices can be edited.", "INVOICE_IMMUTABLE");
      }
      await tx.invoiceLineItem.deleteMany({ where: { invoiceId: existing.id } });
      await tx.invoiceLineItem.createMany({
        data: totals.lines.map((line, index) => ({
          organizationId: input.organizationId,
          invoiceId: existing.id,
          description: line.description,
          quantityMilli: line.quantityMilli,
          unitPriceCents: line.unitPriceCents,
          lineCents: line.lineCents,
          sortOrder: index,
        })),
      });
    });
  } catch (error) {
    if (isUniqueNumber(error)) {
      throw new ConflictError("That invoice number is already in use.");
    }
    throw error;
  }

  await writeAuditLog(
    {
      organizationId: input.organizationId,
      actorUserId: input.actorUserId,
      action: "invoice.edited",
      entityType: "invoice",
      entityId: existing.id,
      metadata: { number, totalCents: totals.totalCents },
    },
    db,
  );

  return getInvoiceDetailForOrg(db, input);
}

export async function issueInvoice(
  db: PrismaClient,
  input: OrgScope & { actorUserId: string; organizationName: string; invoiceId: string },
) {
  const existing = await getInvoiceDetailForOrg(db, input);
  if (!existing) throw new NotFoundError("Invoice not found.");
  if (existing.status !== "DRAFT") {
    throw new ConflictError("Only draft invoices can be issued.", "INVOICE_IMMUTABLE");
  }
  if (existing.lineItems.length === 0) {
    throw new ConflictError("Add at least one line item before issuing.");
  }

  const issuedAt = new Date();
  try {
    await db.$transaction(async (tx) => {
      const claimed = await tx.invoice.updateMany({
        where: {
          id: existing.id,
          organizationId: input.organizationId,
          status: "DRAFT",
          deletedAt: null,
        },
        data: { status: "ISSUED", issuedAt },
      });
      if (claimed.count !== 1) {
        throw new ConflictError("Only draft invoices can be issued.", "INVOICE_IMMUTABLE");
      }
      await tx.invoiceVersion.create({
        data: {
          organizationId: input.organizationId,
          invoiceId: existing.id,
          version: existing.currentVersion,
          number: existing.number,
          currency: existing.currency,
          subtotalCents: existing.subtotalCents,
          discountCents: existing.discountCents,
          taxBps: existing.taxBps,
          taxLabel: existing.taxLabel,
          taxCents: existing.taxCents,
          totalCents: existing.totalCents,
          notes: existing.notes,
          paymentTerms: existing.paymentTerms,
          bankName: existing.bankName,
          bankAccountName: existing.bankAccountName,
          bankAccountNumber: existing.bankAccountNumber,
          bankIban: existing.bankIban,
          bankSwiftOrBic: existing.bankSwiftOrBic,
          bankAccountsJson: existing.bankAccountsJson,
          clientName: existing.client.name,
          clientCompany: existing.client.company,
          clientEmail: existing.client.email ?? null,
          organizationName: input.organizationName,
          contractId: existing.contractId,
          contractTitle: existing.contract?.title ?? null,
          dueAt: existing.dueAt,
          issuedAt,
          lineItemsJson: JSON.stringify(
            existing.lineItems.map((line) => ({
              description: line.description,
              quantityMilli: line.quantityMilli,
              unitPriceCents: line.unitPriceCents,
              lineCents: line.lineCents,
            })),
          ),
          isImmutable: true,
        },
      });
    });
  } catch (error) {
    if (error instanceof ConflictError) throw error;
    if (isUniqueNumber(error)) {
      throw new ConflictError("Only draft invoices can be issued.", "INVOICE_IMMUTABLE");
    }
    throw error;
  }

  await writeAuditLog(
    {
      organizationId: input.organizationId,
      actorUserId: input.actorUserId,
      action: "invoice.issued",
      entityType: "invoice",
      entityId: existing.id,
      metadata: {
        number: existing.number,
        version: existing.currentVersion,
        totalCents: existing.totalCents,
        currency: existing.currency,
      },
    },
    db,
  );
  await notifyInvoiceIssued(db, {
    organizationId: input.organizationId,
    organizationName: input.organizationName,
    invoiceId: existing.id,
    number: existing.number,
    version: existing.currentVersion,
    totalCents: existing.totalCents,
    currency: existing.currency,
    dueAt: existing.dueAt,
    clientName: existing.client.name,
    clientEmail: existing.client.email,
  });

  return getInvoiceDetailForOrg(db, input);
}

export async function voidInvoice(
  db: PrismaClient,
  input: OrgScope & { actorUserId: string; invoiceId: string },
) {
  const existing = await getInvoiceForOrg(db, input);
  if (!existing) throw new NotFoundError("Invoice not found.");
  if (existing.status !== "ISSUED") {
    throw new ConflictError("Only issued invoices with no recorded payments can be voided.");
  }

  const recordedPayments = await db.payment.count({
    where: {
      ...forOrganization(input.organizationId),
      invoiceId: existing.id,
      status: "RECORDED",
    },
  });
  if (recordedPayments > 0) {
    throw new ConflictError("Reverse recorded payments before voiding this invoice.");
  }

  const claimed = await db.invoice.updateMany({
    where: {
      id: existing.id,
      organizationId: input.organizationId,
      status: "ISSUED",
      deletedAt: null,
    },
    data: { status: "VOID", voidedAt: new Date() },
  });
  if (claimed.count !== 1) {
    throw new ConflictError("Only issued invoices with no recorded payments can be voided.");
  }

  await writeAuditLog(
    {
      organizationId: input.organizationId,
      actorUserId: input.actorUserId,
      action: "invoice.voided",
      entityType: "invoice",
      entityId: existing.id,
      metadata: { number: existing.number },
    },
    db,
  );

  return getInvoiceDetailForOrg(db, input);
}

export async function getInvoiceSnapshotForPdf(
  db: PrismaClient,
  input: OrgScope & { invoiceId: string; version?: number },
) {
  const invoice = await getInvoiceForOrg(db, input);
  if (!invoice) return null;
  const versionNumber = input.version ?? invoice.currentVersion;
  const row = await db.invoiceVersion.findFirst({
    where: {
      invoiceId: invoice.id,
      version: versionNumber,
      ...forOrganization(input.organizationId),
    },
  });
  if (!row) return null;
  return { invoice, snapshot: snapshotFromVersion(row) };
}
