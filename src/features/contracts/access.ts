import type { PrismaClient } from "@prisma/client";
import { authorizeApiRequest, type ApiAuthIdentity } from "@/server/api-auth";
import { ConflictError, NotFoundError } from "@/server/errors";
import { contractInputSchema, customClausesInputSchema, type ContractInput } from "@/features/contracts/schema";
import { parseBuilderSnapshot } from "@/features/contracts/builder";
import {
  cancelContract,
  completeContract,
  createContract,
  getContractDetailForOrg,
  getContractForOrg,
  issueContract,
  listContracts,
  reviseContract,
  toPublicContract,
  updateDraftContract,
} from "@/features/contracts/service";

export type AccessSession = ApiAuthIdentity;

export type JsonResponse<T> = {
  status: number;
  body: T;
};

const NOT_FOUND = "Contract not found.";

function publicError(message: string) {
  return { error: message };
}

export async function handleListContracts(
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
  const authz = await authorizeApiRequest(db, session, "contracts:read");
  if (!authz.ok) return authz.response;

  const result = await listContracts(db, {
    organizationId: authz.organizationId,
    q: query.q,
    status:
      query.status === "DRAFT" ||
      query.status === "ACTIVE" ||
      query.status === "COMPLETED" ||
      query.status === "CANCELLED"
        ? query.status
        : "all",
    sort:
      query.sort === "title" || query.sort === "value" || query.sort === "start"
        ? query.sort
        : "updated",
    dir: query.dir === "asc" ? "asc" : "desc",
    page: query.page,
    clientId: query.clientId,
  });

  return {
    status: 200,
    body: {
      items: result.items.map(toPublicContract),
      total: result.total,
      page: result.page,
      pageCount: result.pageCount,
    },
  };
}

export async function handleGetContract(
  db: PrismaClient,
  session: AccessSession | null,
  contractId: string,
) {
  const authz = await authorizeApiRequest(db, session, "contracts:read");
  if (!authz.ok) return authz.response;

  const contract = await getContractDetailForOrg(db, {
    organizationId: authz.organizationId,
    contractId,
  });
  if (!contract) {
    return { status: 404, body: publicError(NOT_FOUND) };
  }

  return { status: 200, body: { contract: toPublicContract(contract) } };
}

export async function handleCreateContract(
  db: PrismaClient,
  session: AccessSession | null,
  raw: Record<string, unknown>,
) {
  const authz = await authorizeApiRequest(db, session, "contracts:write");
  if (!authz.ok) return authz.response;

  const parsed = contractInputSchema.safeParse(raw);
  if (!parsed.success) {
    return { status: 400, body: publicError("Check the contract details and try again.") };
  }

  try {
    const extras = templateCreateFrom(raw);
    const contract = await createContract(db, {
      organizationId: authz.organizationId,
      organizationName: authz.organizationName,
      actorUserId: authz.userId,
      data: parsed.data,
      templateId: extras.templateId,
      templateVersion: extras.templateVersion,
      clauseKeys: extras.clauseKeys,
      customVariables: extras.customVariables,
      customClauses: extras.customClauses,
      builderSnapshot: extras.builderSnapshot,
    });
    return { status: 201, body: { contract: toPublicContract(contract) } };
  } catch (error) {
    return mapWriteError(error);
  }
}

export async function handleUpdateContract(
  db: PrismaClient,
  session: AccessSession | null,
  contractId: string,
  raw: Record<string, unknown>,
) {
  const authz = await authorizeApiRequest(db, session, "contracts:write");
  if (!authz.ok) return authz.response;

  const parsed = contractInputSchema.safeParse(raw);
  if (!parsed.success) {
    return { status: 400, body: publicError("Check the contract details and try again.") };
  }

  const existing = await getContractForOrg(db, {
    organizationId: authz.organizationId,
    contractId,
  });
  if (!existing) {
    return { status: 404, body: publicError(NOT_FOUND) };
  }

  try {
    const extras = templateCreateFrom(raw);
    const contract = await updateDraftContract(db, {
      organizationId: authz.organizationId,
      organizationName: authz.organizationName,
      actorUserId: authz.userId,
      contractId,
      data: parsed.data satisfies ContractInput,
      builderSnapshot: extras.builderSnapshot,
      customVariables: extras.customVariables,
    });
    if (!contract) {
      return { status: 404, body: publicError(NOT_FOUND) };
    }
    return { status: 200, body: { contract: toPublicContract(contract) } };
  } catch (error) {
    return mapWriteError(error);
  }
}

export async function handleIssueContract(
  db: PrismaClient,
  session: AccessSession | null,
  contractId: string,
) {
  return runLifecycle(db, session, contractId, issueContract);
}

export async function handleReviseContract(
  db: PrismaClient,
  session: AccessSession | null,
  contractId: string,
) {
  return runLifecycle(db, session, contractId, reviseContract);
}

export async function handleCompleteContract(
  db: PrismaClient,
  session: AccessSession | null,
  contractId: string,
) {
  return runLifecycle(db, session, contractId, completeContract);
}

export async function handleCancelContract(
  db: PrismaClient,
  session: AccessSession | null,
  contractId: string,
) {
  return runLifecycle(db, session, contractId, cancelContract);
}

async function runLifecycle(
  db: PrismaClient,
  session: AccessSession | null,
  contractId: string,
  action: typeof issueContract,
) {
  const authz = await authorizeApiRequest(db, session, "contracts:write");
  if (!authz.ok) return authz.response;

  const existing = await getContractForOrg(db, {
    organizationId: authz.organizationId,
    contractId,
  });
  if (!existing) {
    return { status: 404, body: publicError(NOT_FOUND) };
  }

  try {
    const contract = await action(db, {
      organizationId: authz.organizationId,
      actorUserId: authz.userId,
      contractId,
    });
    if (!contract) {
      return { status: 404, body: publicError(NOT_FOUND) };
    }
    return { status: 200, body: { contract: toPublicContract(contract) } };
  } catch (error) {
    return mapWriteError(error);
  }
}

function mapWriteError(error: unknown): JsonResponse<{ error: string }> {
  if (error instanceof NotFoundError) {
    return { status: 404, body: publicError(error.message) };
  }
  if (error instanceof ConflictError) {
    return { status: 409, body: publicError(error.message) };
  }
  return { status: 400, body: publicError("Unable to update the contract right now. Please try again.") };
}

function templateCreateFrom(raw: Record<string, unknown>) {
  const templateId =
    typeof raw.templateId === "string" && raw.templateId.trim() ? raw.templateId.trim() : undefined;

  let templateVersion: number | undefined;
  if (typeof raw.templateVersion === "number" && Number.isInteger(raw.templateVersion) && raw.templateVersion > 0) {
    templateVersion = raw.templateVersion;
  } else if (typeof raw.templateVersion === "string" && raw.templateVersion.trim()) {
    const parsed = Number.parseInt(raw.templateVersion, 10);
    if (Number.isInteger(parsed) && parsed > 0) templateVersion = parsed;
  }

  let clauseKeys: string[] | undefined;
  if (Array.isArray(raw.clauseKeys)) {
    clauseKeys = raw.clauseKeys.filter((item): item is string => typeof item === "string" && Boolean(item.trim()));
  } else if (typeof raw.clauseKeys === "string" && raw.clauseKeys.trim()) {
    clauseKeys = [raw.clauseKeys.trim()];
  }

  let customVariables: Record<string, string> | undefined;
  if (raw.customVariables && typeof raw.customVariables === "object" && !Array.isArray(raw.customVariables)) {
    customVariables = {};
    for (const [key, value] of Object.entries(raw.customVariables as Record<string, unknown>)) {
      if (typeof value === "string" && value.trim()) {
        customVariables[key] = value.trim();
      }
    }
  }

  let customClauses: Array<{ title: string; body: string }> | undefined;
  if (Array.isArray(raw.customClauses)) {
    const parsed = customClausesInputSchema.safeParse(raw.customClauses);
    if (parsed.success) customClauses = parsed.data;
  }

  const builderSnapshot = parseBuilderSnapshot(raw.builderSnapshot);

  return { templateId, templateVersion, clauseKeys, customVariables, customClauses, builderSnapshot: builderSnapshot ?? undefined };
}

export function responseLeaksContract(body: unknown, secret: string) {
  return JSON.stringify(body).includes(secret);
}
