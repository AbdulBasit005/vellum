import type { Prisma, PrismaClient } from "@prisma/client";
import {
  PAGE_SIZE,
  salarySlipTotals,
  serializeSalaryLines,
  type EmployeeInput,
  type EmployeeStatus,
  type SalarySlipInput,
} from "@/features/employees/schema";
import { slipFromRow } from "@/features/employees/snapshot";
import { containsInsensitive } from "@/lib/search";
import { writeAuditLog } from "@/server/audit";
import { ConflictError, NotFoundError } from "@/server/errors";
import { forOrganization } from "@/server/tenant";

type OrgScope = { organizationId: string };

function employeeScope(organizationId: string, employeeId: string) {
  return {
    id: employeeId,
    ...forOrganization(organizationId),
    deletedAt: null,
  };
}

function emptyToNull(value: string | undefined) {
  return value?.trim() ? value.trim() : null;
}

function isUniqueNumber(error: unknown) {
  if (!error || typeof error !== "object" || !("code" in error)) return false;
  return error.code === "P2002";
}

export function toPublicEmployee<T extends { organizationId: string }>(employee: T) {
  return employee;
}

export async function listEmployees(
  db: PrismaClient,
  input: OrgScope & {
    q?: string;
    status?: "all" | EmployeeStatus;
    page?: number;
  },
) {
  const page = input.page ?? 1;
  const q = input.q?.trim() ?? "";
  const where: Prisma.EmployeeWhereInput = {
    ...forOrganization(input.organizationId),
    deletedAt: null,
  };

  if (input.status && input.status !== "all") {
    where.status = input.status;
  }

  if (q) {
    where.OR = [
      { name: containsInsensitive(q) },
      { email: containsInsensitive(q) },
      { title: containsInsensitive(q) },
    ];
  }

  const [total, items] = await Promise.all([
    db.employee.count({ where }),
    db.employee.findMany({
      where,
      orderBy: [{ name: "asc" }],
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      include: {
        _count: { select: { salarySlips: true } },
      },
    }),
  ]);

  return {
    items,
    total,
    page,
    pageSize: PAGE_SIZE,
    pageCount: Math.max(1, Math.ceil(total / PAGE_SIZE)),
  };
}

export async function getEmployeeForOrg(
  db: PrismaClient,
  input: OrgScope & { employeeId: string },
) {
  return db.employee.findFirst({
    where: employeeScope(input.organizationId, input.employeeId),
  });
}

export async function getEmployeeDetailForOrg(
  db: PrismaClient,
  input: OrgScope & { employeeId: string },
) {
  return db.employee.findFirst({
    where: employeeScope(input.organizationId, input.employeeId),
    include: {
      salarySlips: {
        where: forOrganization(input.organizationId),
        orderBy: [{ periodEnd: "desc" }, { issuedAt: "desc" }],
        take: 100,
      },
    },
  });
}

export async function createEmployee(
  db: PrismaClient,
  input: OrgScope & { actorUserId: string; data: EmployeeInput },
) {
  const employee = await db.employee.create({
    data: {
      organizationId: input.organizationId,
      name: input.data.name,
      email: emptyToNull(input.data.email),
      title: emptyToNull(input.data.title),
      status: input.data.status ?? "ACTIVE",
      startDate: input.data.startDate ?? null,
      endDate: input.data.endDate ?? null,
      baseSalaryCents: input.data.baseSalaryCents ?? null,
      currency: input.data.currency ?? null,
      notes: emptyToNull(input.data.notes),
    },
  });

  await writeAuditLog(
    {
      organizationId: input.organizationId,
      actorUserId: input.actorUserId,
      action: "employee.created",
      entityType: "employee",
      entityId: employee.id,
      metadata: { name: employee.name },
    },
    db,
  );

  return employee;
}

export async function updateEmployee(
  db: PrismaClient,
  input: OrgScope & { actorUserId: string; employeeId: string; data: EmployeeInput },
) {
  const existing = await getEmployeeForOrg(db, input);
  if (!existing) throw new NotFoundError("Employee not found.");

  const employee = await db.employee.update({
    where: { id: existing.id },
    data: {
      name: input.data.name,
      email: emptyToNull(input.data.email),
      title: emptyToNull(input.data.title),
      status: input.data.status ?? existing.status,
      startDate: input.data.startDate ?? null,
      endDate: input.data.endDate ?? null,
      baseSalaryCents: input.data.baseSalaryCents ?? null,
      currency: input.data.currency ?? null,
      notes: emptyToNull(input.data.notes),
    },
  });

  await writeAuditLog(
    {
      organizationId: input.organizationId,
      actorUserId: input.actorUserId,
      action: "employee.edited",
      entityType: "employee",
      entityId: employee.id,
      metadata: { name: employee.name },
    },
    db,
  );

  return employee;
}

export async function nextSalarySlipNumber(db: PrismaClient, organizationId: string) {
  const year = new Date().getUTCFullYear();
  const prefix = `SLIP-${year}-`;
  const last = await db.salarySlip.findFirst({
    where: { ...forOrganization(organizationId), number: { startsWith: prefix } },
    orderBy: { number: "desc" },
    select: { number: true },
  });
  const current = last?.number.slice(prefix.length) ?? "0000";
  const seq = Number.parseInt(current, 10);
  const next = Number.isInteger(seq) ? seq + 1 : 1;
  return `${prefix}${String(next).padStart(4, "0")}`;
}

export async function createSalarySlip(
  db: PrismaClient,
  input: OrgScope & { actorUserId: string; employeeId: string; data: SalarySlipInput },
) {
  const employee = await getEmployeeForOrg(db, input);
  if (!employee || employee.status !== "ACTIVE") {
    throw new NotFoundError("Employee not found.");
  }

  const organization = await db.organization.findFirst({
    where: { id: input.organizationId },
    select: { name: true, defaultCurrency: true },
  });
  if (!organization) throw new NotFoundError("Organization not found.");

  const currency = input.data.currency ?? employee.currency ?? organization.defaultCurrency;
  const totals = salarySlipTotals(input.data);
  const number = await nextSalarySlipNumber(db, input.organizationId);
  const issuedAt = new Date();
  const linesJson = serializeSalaryLines(input.data.lines ?? []);

  try {
    const slip = await db.salarySlip.create({
      data: {
        organizationId: input.organizationId,
        employeeId: employee.id,
        number,
        periodStart: input.data.periodStart,
        periodEnd: input.data.periodEnd,
        currency,
        basicCents: input.data.basicCents,
        allowancesCents: totals.allowancesCents,
        deductionsCents: totals.deductionsCents,
        linesJson,
        grossCents: totals.grossCents,
        netCents: totals.netCents,
        notes: emptyToNull(input.data.notes),
        employeeName: employee.name,
        employeeTitle: employee.title,
        employeeEmail: employee.email,
        organizationName: organization.name,
        issuedAt,
      },
    });

    await writeAuditLog(
      {
        organizationId: input.organizationId,
        actorUserId: input.actorUserId,
        action: "salary_slip.created",
        entityType: "salary_slip",
        entityId: slip.id,
        metadata: { number: slip.number, name: employee.name },
      },
      db,
    );

    return slip;
  } catch (error) {
    if (isUniqueNumber(error)) {
      throw new ConflictError("Unable to allocate a salary slip number. Please try again.");
    }
    throw error;
  }
}

export async function getSalarySlipForOrg(
  db: PrismaClient,
  input: OrgScope & { slipId: string },
) {
  return db.salarySlip.findFirst({
    where: {
      id: input.slipId,
      ...forOrganization(input.organizationId),
    },
    include: {
      employee: {
        select: { id: true, name: true, deletedAt: true },
      },
    },
  });
}

export async function getSalarySlipForPdf(
  db: PrismaClient,
  input: OrgScope & { slipId: string },
) {
  const slip = await db.salarySlip.findFirst({
    where: {
      id: input.slipId,
      ...forOrganization(input.organizationId),
    },
  });
  if (!slip) return null;
  return {
    slip,
    snapshot: slipFromRow(slip),
  };
}

export async function listEmployeeActivity(
  db: PrismaClient,
  input: OrgScope & { employeeId: string },
) {
  const slips = await db.salarySlip.findMany({
    where: {
      ...forOrganization(input.organizationId),
      employeeId: input.employeeId,
    },
    select: { id: true },
    take: 200,
  });
  const slipIds = slips.map((slip) => slip.id);

  return db.auditLog.findMany({
    where: {
      ...forOrganization(input.organizationId),
      OR: [
        { entityType: "employee", entityId: input.employeeId },
        ...(slipIds.length
          ? [{ entityType: "salary_slip", entityId: { in: slipIds } }]
          : []),
      ],
    },
    orderBy: { createdAt: "desc" },
    take: 50,
    include: { actor: { select: { name: true } } },
  });
}
