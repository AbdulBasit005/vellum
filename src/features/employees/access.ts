import type { PrismaClient } from "@prisma/client";
import {
  createEmployee,
  createSalarySlip,
  getEmployeeDetailForOrg,
  getEmployeeForOrg,
  getSalarySlipForOrg,
  getSalarySlipForPdf,
  listEmployees,
  toPublicEmployee,
  updateEmployee,
} from "@/features/employees/service";
import { employeeInputSchema, salarySlipInputSchema, type EmployeeInput } from "@/features/employees/schema";
import { renderSalarySlipPdf, salarySlipDownloadName } from "@/features/employees/pdf";
import { loadOrgBrand } from "@/features/organization/service";
import { pdfBrandFromOrg } from "@/features/organization/brand";
import { writeAuditLog } from "@/server/audit";
import { authorizeApiRequest, type ApiAuthIdentity } from "@/server/api-auth";
import { ConflictError, NotFoundError } from "@/server/errors";

export type AccessSession = ApiAuthIdentity;

export type JsonResponse<T> = {
  status: number;
  body: T;
};

const NOT_FOUND_EMPLOYEE = "Employee not found.";
const NOT_FOUND_SLIP = "Salary slip not found.";

function publicError(message: string) {
  return { error: message };
}

function mapWriteError(error: unknown) {
  if (error instanceof NotFoundError) {
    return { status: 404, body: publicError(error.message) };
  }
  if (error instanceof ConflictError) {
    return { status: 409, body: publicError(error.message) };
  }
  throw error;
}

export async function handleListEmployees(
  db: PrismaClient,
  session: AccessSession | null,
  query: { q?: string; status?: string; page?: number },
) {
  const authz = await authorizeApiRequest(db, session, "employees:read");
  if (!authz.ok) return authz.response;

  const result = await listEmployees(db, {
    organizationId: authz.organizationId,
    q: query.q,
    status: query.status === "ACTIVE" || query.status === "ARCHIVED" ? query.status : "all",
    page: query.page,
  });

  return {
    status: 200,
    body: {
      items: result.items.map(toPublicEmployee),
      total: result.total,
      page: result.page,
      pageCount: result.pageCount,
    },
  };
}

export async function handleGetEmployee(
  db: PrismaClient,
  session: AccessSession | null,
  employeeId: string,
) {
  const authz = await authorizeApiRequest(db, session, "employees:read");
  if (!authz.ok) return authz.response;

  const employee = await getEmployeeDetailForOrg(db, {
    organizationId: authz.organizationId,
    employeeId,
  });
  if (!employee) {
    return { status: 404, body: publicError(NOT_FOUND_EMPLOYEE) };
  }

  return { status: 200, body: { employee: toPublicEmployee(employee) } };
}

export async function handleCreateEmployee(
  db: PrismaClient,
  session: AccessSession | null,
  raw: Record<string, unknown>,
) {
  const authz = await authorizeApiRequest(db, session, "employees:write");
  if (!authz.ok) return authz.response;

  const parsed = employeeInputSchema.safeParse(raw);
  if (!parsed.success) {
    return { status: 400, body: publicError("Invalid employee details.") };
  }

  const employee = await createEmployee(db, {
    organizationId: authz.organizationId,
    actorUserId: authz.userId,
    data: parsed.data,
  });

  return { status: 201, body: { employee: toPublicEmployee(employee) } };
}

export async function handleUpdateEmployee(
  db: PrismaClient,
  session: AccessSession | null,
  employeeId: string,
  raw: Record<string, unknown>,
) {
  const authz = await authorizeApiRequest(db, session, "employees:write");
  if (!authz.ok) return authz.response;

  const parsed = employeeInputSchema.safeParse(raw);
  if (!parsed.success) {
    return { status: 400, body: publicError("Invalid employee details.") };
  }

  try {
    const employee = await updateEmployee(db, {
      organizationId: authz.organizationId,
      actorUserId: authz.userId,
      employeeId,
      data: parsed.data as EmployeeInput,
    });
    return { status: 200, body: { employee: toPublicEmployee(employee) } };
  } catch (error) {
    return mapWriteError(error);
  }
}

export async function handleCreateSalarySlip(
  db: PrismaClient,
  session: AccessSession | null,
  employeeId: string,
  raw: Record<string, unknown>,
) {
  const authz = await authorizeApiRequest(db, session, "employees:write");
  if (!authz.ok) return authz.response;

  const parsed = salarySlipInputSchema.safeParse(raw);
  if (!parsed.success) {
    return { status: 400, body: publicError("Invalid salary slip details.") };
  }

  try {
    const slip = await createSalarySlip(db, {
      organizationId: authz.organizationId,
      actorUserId: authz.userId,
      employeeId,
      data: parsed.data,
    });
    return { status: 201, body: { salarySlip: slip } };
  } catch (error) {
    return mapWriteError(error);
  }
}

export async function handleGetSalarySlip(
  db: PrismaClient,
  session: AccessSession | null,
  slipId: string,
) {
  const authz = await authorizeApiRequest(db, session, "employees:read");
  if (!authz.ok) return authz.response;

  const slip = await getSalarySlipForOrg(db, {
    organizationId: authz.organizationId,
    slipId,
  });
  if (!slip) {
    return { status: 404, body: publicError(NOT_FOUND_SLIP) };
  }

  return { status: 200, body: { salarySlip: slip } };
}

export async function handleGetSalarySlipPdf(
  db: PrismaClient,
  session: AccessSession | null,
  slipId: string,
  query: { download?: boolean },
) {
  const authz = await authorizeApiRequest(db, session, "employees:read");
  if (!authz.ok) return authz.response;

  const loaded = await getSalarySlipForPdf(db, {
    organizationId: authz.organizationId,
    slipId,
  });
  if (!loaded) {
    return { status: 404, body: publicError(NOT_FOUND_SLIP) };
  }

  const brand = pdfBrandFromOrg(await loadOrgBrand(db, authz.organizationId));
  const buffer = await renderSalarySlipPdf(loaded.snapshot, brand);
  if (query.download) {
    await writeAuditLog(
      {
        organizationId: authz.organizationId,
        actorUserId: authz.userId,
        action: "salary_slip.pdf_downloaded",
        entityType: "salary_slip",
        entityId: loaded.slip.id,
        metadata: { number: loaded.snapshot.number },
      },
      db,
    );
  }

  return {
    status: 200 as const,
    body: {
      buffer,
      filename: salarySlipDownloadName(loaded.snapshot.number),
      contentType: "application/pdf" as const,
    },
  };
}

export function responseLeaksEmployee(body: unknown, secret: string) {
  if (body instanceof Buffer) {
    return body.toString("latin1").includes(secret) || body.toString("utf8").includes(secret);
  }
  return JSON.stringify(body).includes(secret);
}

export async function assertEmployeeInOrg(
  db: PrismaClient,
  organizationId: string,
  employeeId: string,
) {
  return getEmployeeForOrg(db, { organizationId, employeeId });
}
