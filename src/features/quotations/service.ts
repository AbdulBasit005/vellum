import type { Prisma, PrismaClient } from "@prisma/client";
import { getClientForOrg } from "@/features/clients/service";
import { calculateQuotationTotals, type QuotationPackageLine } from "@/features/quotations/money";
import {
  PAGE_SIZE,
  type QuotationInput,
  type QuotationServiceInput,
  type QuotationSort,
  type QuotationStatus,
} from "@/features/quotations/schema";
import { canAcceptOrDeclineQuotation, canVoidQuotation } from "@/features/quotations/status";
import { containsInsensitive } from "@/lib/search";
import { writeAuditLog } from "@/server/audit";
import { ConflictError, NotFoundError } from "@/server/errors";
import { forOrganization } from "@/server/tenant";

type OrgScope = { organizationId: string };

export type StoredQuotationPackage = QuotationPackageLine & { lineCents: number };
export type StoredQuotationService = { name: string; description?: string };

function quotationScope(organizationId: string, quotationId: string) {
  return {
    id: quotationId,
    ...forOrganization(organizationId),
    deletedAt: null,
  };
}

function isUniqueNumber(error: unknown) {
  if (!error || typeof error !== "object" || !("code" in error)) return false;
  return error.code === "P2002";
}

function emptyToNull(value: string | undefined) {
  return value?.trim() ? value.trim() : null;
}

function formatClientAddress(client: {
  addressLine1: string | null;
  addressLine2: string | null;
  city: string | null;
  region: string | null;
  postalCode: string | null;
  country: string | null;
}) {
  const cityLine = [client.city, client.region, client.postalCode].filter(Boolean).join(", ");
  return [client.addressLine1, client.addressLine2, cityLine || null, client.country]
    .filter(Boolean)
    .join("\n");
}

export function parsePackagesJson(raw: string): StoredQuotationPackage[] {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((item) => {
        if (!item || typeof item !== "object" || Array.isArray(item)) return null;
        const row = item as Record<string, unknown>;
        if (typeof row.title !== "string" || typeof row.unitLabel !== "string") return null;
        if (typeof row.quantity !== "number" || !Number.isInteger(row.quantity)) return null;
        if (typeof row.unitPriceCents !== "number" || !Number.isInteger(row.unitPriceCents)) return null;
        const lineCents =
          typeof row.lineCents === "number" && Number.isInteger(row.lineCents)
            ? row.lineCents
            : row.quantity * row.unitPriceCents;
        return {
          title: row.title,
          quantity: row.quantity,
          unitLabel: row.unitLabel,
          unitPriceCents: row.unitPriceCents,
          lineCents,
          ...(typeof row.note === "string" && row.note ? { note: row.note } : {}),
          ...(typeof row.objective === "string" && row.objective ? { objective: row.objective } : {}),
        } satisfies StoredQuotationPackage;
      })
      .filter((item): item is StoredQuotationPackage => item != null);
  } catch {
    return [];
  }
}

export function parseServicesJson(raw: string): StoredQuotationService[] {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((item) => {
        if (!item || typeof item !== "object" || Array.isArray(item)) return null;
        const row = item as Record<string, unknown>;
        if (typeof row.name !== "string" || !row.name.trim()) return null;
        return {
          name: row.name.trim(),
          ...(typeof row.description === "string" && row.description.trim()
            ? { description: row.description.trim() }
            : {}),
        } satisfies StoredQuotationService;
      })
      .filter((item): item is StoredQuotationService => item != null);
  } catch {
    return [];
  }
}

export function parseTermsJson(raw: string): string[] {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item): item is string => typeof item === "string")
      .map((item) => item.trim())
      .filter(Boolean);
  } catch {
    return [];
  }
}

function serializePackages(packages: StoredQuotationPackage[]) {
  return JSON.stringify(
    packages.map((pkg) => ({
      title: pkg.title,
      quantity: pkg.quantity,
      unitLabel: pkg.unitLabel,
      unitPriceCents: pkg.unitPriceCents,
      lineCents: pkg.lineCents,
      ...(pkg.note ? { note: pkg.note } : {}),
      ...(pkg.objective ? { objective: pkg.objective } : {}),
    })),
  );
}

function serializeServices(services: QuotationServiceInput[]) {
  return JSON.stringify(
    services.map((service) => ({
      name: service.name,
      ...(service.description ? { description: service.description } : {}),
    })),
  );
}

function serializeTerms(terms: string[]) {
  return JSON.stringify(terms);
}

function totalsFromInput(data: QuotationInput) {
  return calculateQuotationTotals({
    packages: data.packages.map((pkg) => ({
      title: pkg.title,
      quantity: pkg.quantity,
      unitLabel: pkg.unitLabel,
      unitPriceCents: pkg.unitPrice,
      ...(pkg.note ? { note: pkg.note } : {}),
      ...(pkg.objective ? { objective: pkg.objective } : {}),
    })),
    serviceChargeCents: data.serviceCharge ?? 0,
  });
}

const publicSelect = {
  client: { select: { id: true, name: true, company: true, email: true } },
} satisfies Prisma.QuotationInclude;

export function toPublicQuotation<
  T extends {
    organizationId: string;
    packagesJson: string;
    servicesJson: string;
    termsJson: string;
    client?: { id: string; name: string; company: string | null; email?: string | null } | null;
  },
>(quotation: T) {
  const { organizationId: _organizationId, client, packagesJson, servicesJson, termsJson, ...rest } =
    quotation;
  void _organizationId;
  return {
    ...rest,
    packagesJson,
    servicesJson,
    termsJson,
    packages: parsePackagesJson(packagesJson),
    services: parseServicesJson(servicesJson),
    terms: parseTermsJson(termsJson),
    client: client
      ? { id: client.id, name: client.name, company: client.company, email: client.email ?? null }
      : null,
  };
}

export async function nextQuotationNumber(db: PrismaClient, organizationId: string) {
  const year = new Date().getUTCFullYear();
  const prefix = `QT-${year}-`;
  const last = await db.quotation.findFirst({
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

export async function listQuotations(
  db: PrismaClient,
  input: OrgScope & {
    q?: string;
    status?: "all" | QuotationStatus;
    sort?: QuotationSort;
    dir?: "asc" | "desc";
    page?: number;
    clientId?: string;
  },
) {
  const page = input.page ?? 1;
  const q = input.q?.trim() ?? "";

  const where: Prisma.QuotationWhereInput = {
    ...forOrganization(input.organizationId),
    deletedAt: null,
    ...(input.clientId ? { clientId: input.clientId } : {}),
  };

  const and: Prisma.QuotationWhereInput[] = [];
  if (input.status && input.status !== "all") {
    and.push({ status: input.status });
  }
  if (q) {
    and.push({
      OR: [
        { number: containsInsensitive(q) },
        { title: containsInsensitive(q) },
        { subject: containsInsensitive(q) },
        { client: { name: containsInsensitive(q) } },
        { client: { company: containsInsensitive(q) } },
      ],
    });
  }
  if (and.length) where.AND = and;

  const orderBy: Prisma.QuotationOrderByWithRelationInput =
    input.sort === "number"
      ? { number: input.dir ?? "desc" }
      : input.sort === "total"
        ? { totalCents: input.dir ?? "desc" }
        : input.sort === "valid"
          ? { validUntil: input.dir ?? "desc" }
          : { updatedAt: input.dir ?? "desc" };

  const [total, items] = await Promise.all([
    db.quotation.count({ where }),
    db.quotation.findMany({
      where,
      include: publicSelect,
      orderBy,
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
    }),
  ]);

  return {
    items: items.map((item) => toPublicQuotation(item)),
    total,
    page,
    pageCount: Math.max(1, Math.ceil(total / PAGE_SIZE)),
  };
}

export async function getQuotationForOrg(db: PrismaClient, input: OrgScope & { quotationId: string }) {
  return db.quotation.findFirst({
    where: quotationScope(input.organizationId, input.quotationId),
    include: publicSelect,
  });
}

export async function getQuotationDetailForOrg(
  db: PrismaClient,
  input: OrgScope & { quotationId: string },
) {
  return getQuotationForOrg(db, input);
}

export async function listQuotationActivity(
  db: PrismaClient,
  input: OrgScope & { quotationId: string },
) {
  return db.auditLog.findMany({
    where: {
      ...forOrganization(input.organizationId),
      entityType: "quotation",
      entityId: input.quotationId,
    },
    include: { actor: { select: { name: true } } },
    orderBy: { createdAt: "desc" },
    take: 50,
  });
}

export async function createQuotation(
  db: PrismaClient,
  input: OrgScope & { actorUserId: string; organizationName: string; data: QuotationInput },
) {
  void input.organizationName;
  const client = await requireClient(db, input.organizationId, input.data.clientId);
  const totals = totalsFromInput(input.data);
  const number = await nextQuotationNumber(db, input.organizationId);

  try {
    const quotation = await db.quotation.create({
      data: {
        organizationId: input.organizationId,
        clientId: client.id,
        number,
        status: "DRAFT",
        currency: input.data.currency ?? "USD",
        title: input.data.title,
        subject: emptyToNull(input.data.subject),
        introBody: emptyToNull(input.data.introBody),
        closingBody: emptyToNull(input.data.closingBody),
        recipientTitle: emptyToNull(input.data.recipientTitle),
        signatoryName: emptyToNull(input.data.signatoryName),
        signatoryTitle: emptyToNull(input.data.signatoryTitle),
        validUntil: input.data.validUntil ?? null,
        serviceChargeCents: totals.serviceChargeCents,
        packagesJson: serializePackages(totals.packages),
        servicesTitle: emptyToNull(input.data.servicesTitle),
        servicesIntro: emptyToNull(input.data.servicesIntro),
        servicesJson: serializeServices(input.data.services ?? []),
        termsJson: serializeTerms(input.data.terms ?? []),
        subtotalCents: totals.subtotalCents,
        totalCents: totals.totalCents,
      },
      include: publicSelect,
    });

    await writeAuditLog(
      {
        organizationId: input.organizationId,
        actorUserId: input.actorUserId,
        action: "quotation.created",
        entityType: "quotation",
        entityId: quotation.id,
        metadata: { number, title: quotation.title, totalCents: totals.totalCents },
      },
      db,
    );

    return quotation;
  } catch (error) {
    if (isUniqueNumber(error)) {
      throw new ConflictError("That quotation number is already in use.");
    }
    throw error;
  }
}

export async function updateDraftQuotation(
  db: PrismaClient,
  input: OrgScope & { actorUserId: string; quotationId: string; data: QuotationInput },
) {
  const existing = await getQuotationForOrg(db, input);
  if (!existing) throw new NotFoundError("Quotation not found.");
  if (existing.status !== "DRAFT") {
    throw new ConflictError("Only draft quotations can be edited.", "QUOTATION_IMMUTABLE");
  }

  const client = await requireClient(db, input.organizationId, input.data.clientId);
  const totals = totalsFromInput(input.data);

  const claimed = await db.quotation.updateMany({
    where: {
      id: existing.id,
      organizationId: input.organizationId,
      status: "DRAFT",
      deletedAt: null,
    },
    data: {
      clientId: client.id,
      currency: input.data.currency ?? existing.currency,
      title: input.data.title,
      subject: emptyToNull(input.data.subject),
      introBody: emptyToNull(input.data.introBody),
      closingBody: emptyToNull(input.data.closingBody),
      recipientTitle: emptyToNull(input.data.recipientTitle),
      signatoryName: emptyToNull(input.data.signatoryName),
      signatoryTitle: emptyToNull(input.data.signatoryTitle),
      validUntil: input.data.validUntil ?? null,
      serviceChargeCents: totals.serviceChargeCents,
      packagesJson: serializePackages(totals.packages),
      servicesTitle: emptyToNull(input.data.servicesTitle),
      servicesIntro: emptyToNull(input.data.servicesIntro),
      servicesJson: serializeServices(input.data.services ?? []),
      termsJson: serializeTerms(input.data.terms ?? []),
      subtotalCents: totals.subtotalCents,
      totalCents: totals.totalCents,
    },
  });
  if (claimed.count !== 1) {
    throw new ConflictError("Only draft quotations can be edited.", "QUOTATION_IMMUTABLE");
  }

  await writeAuditLog(
    {
      organizationId: input.organizationId,
      actorUserId: input.actorUserId,
      action: "quotation.edited",
      entityType: "quotation",
      entityId: existing.id,
      metadata: { number: existing.number, title: input.data.title, totalCents: totals.totalCents },
    },
    db,
  );

  return getQuotationDetailForOrg(db, input);
}

export async function issueQuotation(
  db: PrismaClient,
  input: OrgScope & { actorUserId: string; organizationName: string; quotationId: string },
) {
  const existing = await getQuotationForOrg(db, input);
  if (!existing) throw new NotFoundError("Quotation not found.");
  if (existing.status !== "DRAFT") {
    throw new ConflictError("Only draft quotations can be issued.", "QUOTATION_IMMUTABLE");
  }

  const packages = parsePackagesJson(existing.packagesJson);
  if (packages.length === 0) {
    throw new ConflictError("Add at least one package before issuing.");
  }

  const client = await requireClient(db, input.organizationId, existing.clientId);
  const issuedAt = new Date();
  const claimed = await db.quotation.updateMany({
    where: {
      id: existing.id,
      organizationId: input.organizationId,
      status: "DRAFT",
      deletedAt: null,
    },
    data: {
      status: "ISSUED",
      issuedAt,
      clientName: client.name,
      clientCompany: client.company,
      clientEmail: client.email,
      clientAddress: formatClientAddress(client) || null,
      organizationName: input.organizationName,
    },
  });
  if (claimed.count !== 1) {
    throw new ConflictError("Only draft quotations can be issued.", "QUOTATION_IMMUTABLE");
  }

  await writeAuditLog(
    {
      organizationId: input.organizationId,
      actorUserId: input.actorUserId,
      action: "quotation.issued",
      entityType: "quotation",
      entityId: existing.id,
      metadata: {
        number: existing.number,
        title: existing.title,
        totalCents: existing.totalCents,
        currency: existing.currency,
      },
    },
    db,
  );

  return getQuotationDetailForOrg(db, input);
}

export async function acceptQuotation(
  db: PrismaClient,
  input: OrgScope & { actorUserId: string; quotationId: string },
) {
  const existing = await getQuotationForOrg(db, input);
  if (!existing) throw new NotFoundError("Quotation not found.");
  if (!canAcceptOrDeclineQuotation(existing.status)) {
    throw new ConflictError("Only issued quotations can be accepted.");
  }

  const claimed = await db.quotation.updateMany({
    where: {
      id: existing.id,
      organizationId: input.organizationId,
      status: "ISSUED",
      deletedAt: null,
    },
    data: { status: "ACCEPTED" },
  });
  if (claimed.count !== 1) {
    throw new ConflictError("Only issued quotations can be accepted.");
  }

  await writeAuditLog(
    {
      organizationId: input.organizationId,
      actorUserId: input.actorUserId,
      action: "quotation.accepted",
      entityType: "quotation",
      entityId: existing.id,
      metadata: { number: existing.number, title: existing.title },
    },
    db,
  );

  return getQuotationDetailForOrg(db, input);
}

export async function declineQuotation(
  db: PrismaClient,
  input: OrgScope & { actorUserId: string; quotationId: string },
) {
  const existing = await getQuotationForOrg(db, input);
  if (!existing) throw new NotFoundError("Quotation not found.");
  if (!canAcceptOrDeclineQuotation(existing.status)) {
    throw new ConflictError("Only issued quotations can be declined.");
  }

  const claimed = await db.quotation.updateMany({
    where: {
      id: existing.id,
      organizationId: input.organizationId,
      status: "ISSUED",
      deletedAt: null,
    },
    data: { status: "DECLINED" },
  });
  if (claimed.count !== 1) {
    throw new ConflictError("Only issued quotations can be declined.");
  }

  await writeAuditLog(
    {
      organizationId: input.organizationId,
      actorUserId: input.actorUserId,
      action: "quotation.declined",
      entityType: "quotation",
      entityId: existing.id,
      metadata: { number: existing.number, title: existing.title },
    },
    db,
  );

  return getQuotationDetailForOrg(db, input);
}

export async function voidQuotation(
  db: PrismaClient,
  input: OrgScope & { actorUserId: string; quotationId: string },
) {
  const existing = await getQuotationForOrg(db, input);
  if (!existing) throw new NotFoundError("Quotation not found.");
  if (!canVoidQuotation(existing.status)) {
    throw new ConflictError("Only issued, accepted, or declined quotations can be voided.");
  }

  const claimed = await db.quotation.updateMany({
    where: {
      id: existing.id,
      organizationId: input.organizationId,
      status: { in: ["ISSUED", "ACCEPTED", "DECLINED"] },
      deletedAt: null,
    },
    data: { status: "VOID" },
  });
  if (claimed.count !== 1) {
    throw new ConflictError("Only issued, accepted, or declined quotations can be voided.");
  }

  await writeAuditLog(
    {
      organizationId: input.organizationId,
      actorUserId: input.actorUserId,
      action: "quotation.voided",
      entityType: "quotation",
      entityId: existing.id,
      metadata: { number: existing.number, title: existing.title },
    },
    db,
  );

  return getQuotationDetailForOrg(db, input);
}

export type QuotationPdfModel = {
  id: string;
  number: string;
  status: string;
  currency: string;
  title: string;
  subject: string | null;
  introBody: string | null;
  closingBody: string | null;
  recipientTitle: string | null;
  signatoryName: string | null;
  signatoryTitle: string | null;
  validUntil: Date | null;
  issuedAt: Date | null;
  serviceChargeCents: number;
  packages: StoredQuotationPackage[];
  servicesTitle: string | null;
  servicesIntro: string | null;
  services: StoredQuotationService[];
  terms: string[];
  subtotalCents: number;
  totalCents: number;
  clientName: string;
  clientCompany: string | null;
  clientEmail: string | null;
  clientAddress: string | null;
  organizationName: string;
  generatedAt: Date;
};

export async function getQuotationForPdf(
  db: PrismaClient,
  input: OrgScope & { quotationId: string; organizationName: string },
): Promise<{ quotation: NonNullable<Awaited<ReturnType<typeof getQuotationForOrg>>>; model: QuotationPdfModel } | null> {
  const quotation = await getQuotationForOrg(db, input);
  if (!quotation) return null;

  const liveClient = quotation.client;
  const clientName = quotation.clientName ?? liveClient?.name ?? "Client";
  const clientCompany = quotation.clientCompany ?? liveClient?.company ?? null;
  const clientEmail = quotation.clientEmail ?? liveClient?.email ?? null;
  const clientAddress = quotation.clientAddress;
  const organizationName = quotation.organizationName ?? input.organizationName;

  return {
    quotation,
    model: {
      id: quotation.id,
      number: quotation.number,
      status: quotation.status,
      currency: quotation.currency,
      title: quotation.title,
      subject: quotation.subject,
      introBody: quotation.introBody,
      closingBody: quotation.closingBody,
      recipientTitle: quotation.recipientTitle,
      signatoryName: quotation.signatoryName,
      signatoryTitle: quotation.signatoryTitle,
      validUntil: quotation.validUntil,
      issuedAt: quotation.issuedAt,
      serviceChargeCents: quotation.serviceChargeCents,
      packages: parsePackagesJson(quotation.packagesJson),
      servicesTitle: quotation.servicesTitle,
      servicesIntro: quotation.servicesIntro,
      services: parseServicesJson(quotation.servicesJson),
      terms: parseTermsJson(quotation.termsJson),
      subtotalCents: quotation.subtotalCents,
      totalCents: quotation.totalCents,
      clientName,
      clientCompany,
      clientEmail,
      clientAddress,
      organizationName,
      generatedAt: new Date(),
    },
  };
}
