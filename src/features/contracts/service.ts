import type { Prisma, PrismaClient } from "@prisma/client";
import { containsInsensitive } from "@/lib/search";
import { notifyContractIssued } from "@/features/notifications/events";
import { writeAuditLog } from "@/server/audit";
import { getPublishedTemplateForOrg } from "@/features/templates/service";
import { getOrganizationForOrg } from "@/features/organization/service";
import {
  assertRequiredVariables,
  renderSnapshotDocument,
  renderTemplateDocument,
  replacementContextFrom,
  requiredVariablesInSource,
  unresolvedTemplateTokens,
} from "@/features/templates/render";
import {
  composeSnapshotBody,
  parseBuilderSnapshotJson,
  validateSnapshotForGenerate,
  type ContractBuilderSnapshot,
} from "@/features/contracts/builder";
import { ConflictError, NotFoundError } from "@/server/errors";
import { forOrganization } from "@/server/tenant";
import {
  PAGE_SIZE,
  type ContractInput,
  type ContractSort,
  type ContractStatus,
} from "@/features/contracts/schema";

type OrgScope = {
  organizationId: string;
};

function contractScope(organizationId: string, contractId: string) {
  return {
    id: contractId,
    ...forOrganization(organizationId),
    deletedAt: null,
  };
}

function snapshotFromInput(
  data: ContractInput,
  client: { name: string; company: string | null },
  organizationName: string,
) {
  return {
    title: data.title,
    description: data.description ?? null,
    body: data.body ?? "",
    valueCents: data.value ?? null,
    currency: data.currency ?? "USD",
    startDate: data.startDate ?? null,
    endDate: data.endDate ?? null,
    paymentTerms: data.paymentTerms ?? null,
    clientName: client.name,
    clientCompany: client.company,
    organizationName,
  };
}

export function toPublicContract<
  T extends {
    organizationId: string;
    client?: { id: string; name: string; company: string | null } | null;
  },
>(contract: T) {
  return {
    ...contract,
    client: contract.client
      ? {
          id: contract.client.id,
          name: contract.client.name,
          company: contract.client.company,
        }
      : null,
  };
}

export async function listContracts(
  db: PrismaClient,
  input: OrgScope & {
    q?: string;
    status?: "all" | ContractStatus;
    sort?: ContractSort;
    dir?: "asc" | "desc";
    page?: number;
    clientId?: string;
  },
) {
  const page = input.page ?? 1;
  const q = input.q?.trim() ?? "";
  const dir = input.dir ?? "desc";
  const where: Prisma.ContractWhereInput = {
    ...forOrganization(input.organizationId),
    deletedAt: null,
  };

  if (input.status && input.status !== "all") {
    where.status = input.status;
  }
  if (input.clientId) {
    where.clientId = input.clientId;
  }
  if (q) {
    where.OR = [
      { title: containsInsensitive(q) },
      { client: { is: { name: containsInsensitive(q) } } },
      { client: { is: { company: containsInsensitive(q) } } },
    ];
  }

  const orderBy: Prisma.ContractOrderByWithRelationInput =
    input.sort === "title"
      ? { title: dir }
      : input.sort === "value"
        ? { valueCents: dir }
        : input.sort === "start"
          ? { startDate: dir }
          : { updatedAt: dir };

  const [total, items] = await Promise.all([
    db.contract.count({ where }),
    db.contract.findMany({
      where,
      orderBy,
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      include: {
        client: { select: { id: true, name: true, company: true } },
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

export async function getContractForOrg(
  db: PrismaClient,
  input: OrgScope & { contractId: string },
) {
  return db.contract.findFirst({
    where: contractScope(input.organizationId, input.contractId),
    include: {
      client: { select: { id: true, name: true, company: true } },
    },
  });
}

export async function getContractDetailForOrg(
  db: PrismaClient,
  input: OrgScope & { contractId: string },
) {
  return db.contract.findFirst({
    where: contractScope(input.organizationId, input.contractId),
    include: {
      client: {
        select: {
          id: true,
          name: true,
          company: true,
          email: true,
          phone: true,
          addressLine1: true,
          addressLine2: true,
          city: true,
          region: true,
          postalCode: true,
          country: true,
        },
      },
      versions: { orderBy: { version: "desc" } },
    },
  });
}

async function requireActiveClient(
  db: PrismaClient,
  organizationId: string,
  clientId: string,
) {
  const client = await db.client.findFirst({
    where: {
      id: clientId,
      ...forOrganization(organizationId),
      deletedAt: null,
      status: "ACTIVE",
    },
  });
  if (!client) {
    throw new NotFoundError("Client not found.");
  }
  return client;
}

async function renderContractBody(
  db: PrismaClient,
  input: {
    organizationId: string;
    organizationName: string;
    client: {
      name: string;
      company: string | null;
      email: string | null;
      phone: string | null;
      addressLine1: string | null;
      addressLine2: string | null;
      city: string | null;
      region: string | null;
      postalCode: string | null;
      country: string | null;
    };
    data: ContractInput;
    templateId?: string;
    templateVersion?: number;
    clauseKeys?: string[];
    customVariables?: Record<string, string>;
    customClauses?: Array<{ title: string; body: string }>;
    builderSnapshot?: ContractBuilderSnapshot;
    fallbackBody: string;
    strictSnapshot?: boolean;
  },
) {
  let templateId: string | null = null;
  let templateVersion: number | null = null;
  let body = input.fallbackBody;
  let builderJson: string | null = null;
  const strict = Boolean(input.strictSnapshot);

  const organization = await getOrganizationForOrg(db, input.organizationId);
  const customVariables = {
    ...(input.builderSnapshot?.customVariables ?? {}),
    ...(input.customVariables ?? {}),
  };
  const context = replacementContextFrom({
    organizationName: input.organizationName,
    organization,
    client: input.client,
    data: input.data,
    custom: customVariables,
  });

  if (input.builderSnapshot) {
    if (strict) {
      const validation = validateSnapshotForGenerate(input.builderSnapshot);
      if (validation.error) {
        throw new ConflictError(validation.error);
      }
    }
    if (input.templateId) {
      const published = await getPublishedTemplateForOrg(db, {
        organizationId: input.organizationId,
        templateId: input.templateId,
        version: input.templateVersion,
      });
      if (!published) {
        throw new NotFoundError("Template not found.");
      }
      templateId = published.id;
      templateVersion = published.publishedVersion.version;
      if (strict) {
        const composed = composeSnapshotBody(input.builderSnapshot);
        const missing = requiredVariablesInSource(composed, published.publishedVersion.variables)
          .filter((variable) => variable.source === "CUSTOM")
          .filter((variable) => !(customVariables[variable.key] || variable.defaultValue))
          .map((variable) => variable.key);
        if (missing.length > 0) {
          throw new ConflictError("Fill in the required template fields.");
        }
      }
      body = renderSnapshotDocument({
        snapshot: input.builderSnapshot,
        context,
        variables: published.publishedVersion.variables,
      });
    } else {
      body = renderSnapshotDocument({
        snapshot: input.builderSnapshot,
        context,
        variables: [],
      });
    }
    if (strict) {
      const unresolved = unresolvedTemplateTokens(body);
      if (unresolved.length > 0) {
        throw new ConflictError(
          `Replace unresolved fields before generating: ${unresolved.map((key) => `{{${key}}}`).join(", ")}.`,
        );
      }
    }
    builderJson = JSON.stringify({
      ...input.builderSnapshot,
      customVariables,
    } satisfies ContractBuilderSnapshot);
    return { body, templateId, templateVersion, builderJson };
  }

  if (input.templateId) {
    const published = await getPublishedTemplateForOrg(db, {
      organizationId: input.organizationId,
      templateId: input.templateId,
      version: input.templateVersion,
    });
    if (!published) {
      throw new NotFoundError("Template not found.");
    }
    const version = published.publishedVersion;
    templateId = published.id;
    templateVersion = version.version;
    const missing = assertRequiredVariables(version.body, version.variables, context);
    if (missing.length > 0) {
      throw new ConflictError("Fill in the required template fields.");
    }
    body = renderTemplateDocument({
      body: version.body,
      clauses: version.clauses,
      selectedKeys: input.clauseKeys ?? [],
      variables: version.variables,
      context,
      customClauses: input.customClauses,
    });
  }

  return { body, templateId, templateVersion, builderJson };
}

export async function createContract(
  db: PrismaClient,
  input: OrgScope & {
    actorUserId: string;
    organizationName: string;
    data: ContractInput;
    templateId?: string;
    templateVersion?: number;
    clauseKeys?: string[];
    customVariables?: Record<string, string>;
    customClauses?: Array<{ title: string; body: string }>;
    builderSnapshot?: ContractBuilderSnapshot;
    strictSnapshot?: boolean;
  },
) {
  const client = await requireActiveClient(db, input.organizationId, input.data.clientId);
  const snapshot = snapshotFromInput(input.data, client, input.organizationName);
  const rendered = await renderContractBody(db, {
    organizationId: input.organizationId,
    organizationName: input.organizationName,
    client,
    data: input.data,
    templateId: input.templateId,
    templateVersion: input.templateVersion,
    clauseKeys: input.clauseKeys,
    customVariables: input.customVariables,
    customClauses: input.customClauses,
    builderSnapshot: input.builderSnapshot,
    fallbackBody: snapshot.body,
    strictSnapshot: input.strictSnapshot,
  });

  const contract = await db.$transaction(async (tx) => {
    const created = await tx.contract.create({
      data: {
        organizationId: input.organizationId,
        clientId: client.id,
        templateId: rendered.templateId,
        title: snapshot.title,
        description: snapshot.description,
        status: "DRAFT",
        currentVersion: 1,
        valueCents: snapshot.valueCents,
        currency: snapshot.currency,
        startDate: snapshot.startDate,
        endDate: snapshot.endDate,
        paymentTerms: snapshot.paymentTerms,
      },
    });

    await tx.contractVersion.create({
      data: {
        organizationId: input.organizationId,
        contractId: created.id,
        version: 1,
        isImmutable: false,
        isSignedSnapshot: false,
        templateVersion: rendered.templateVersion,
        builderJson: rendered.builderJson,
        ...snapshot,
        body: rendered.body,
      },
    });

    return created;
  });

  await writeAuditLog(
    {
      organizationId: input.organizationId,
      actorUserId: input.actorUserId,
      action: "contract.created",
      entityType: "contract",
      entityId: contract.id,
      metadata: {
        title: contract.title,
        version: 1,
        templateId: rendered.templateId ?? undefined,
        templateVersion: rendered.templateVersion ?? undefined,
      },
    },
    db,
  );

  const created = await getContractForOrg(db, {
    organizationId: input.organizationId,
    contractId: contract.id,
  });
  if (!created) {
    throw new NotFoundError("Contract not found.");
  }
  return created;
}

export async function updateDraftContract(
  db: PrismaClient,
  input: OrgScope & {
    actorUserId: string;
    organizationName: string;
    contractId: string;
    data: ContractInput;
    customVariables?: Record<string, string>;
    builderSnapshot?: ContractBuilderSnapshot;
    strictSnapshot?: boolean;
  },
) {
  const existing = await getContractForOrg(db, input);
  if (!existing) {
    throw new NotFoundError("Contract not found.");
  }
  if (existing.status !== "DRAFT") {
    throw new ConflictError("Only draft contracts can be edited.", "CONTRACT_IMMUTABLE");
  }

  const client = await requireActiveClient(db, input.organizationId, input.data.clientId);
  const snapshot = snapshotFromInput(input.data, client, input.organizationName);

  const current = await db.contractVersion.findFirst({
    where: {
      contractId: existing.id,
      version: existing.currentVersion,
      ...forOrganization(input.organizationId),
    },
  });
  if (!current) {
    throw new NotFoundError("Contract not found.");
  }
  if (current.isImmutable || current.isSignedSnapshot) {
    throw new ConflictError("This version can no longer be changed.", "CONTRACT_IMMUTABLE");
  }

  const builderSnapshot = input.builderSnapshot;
  let nextSnapshot = snapshot;
  let nextBuilderJson = current.builderJson;
  if (builderSnapshot) {
    const rendered = await renderContractBody(db, {
      organizationId: input.organizationId,
      organizationName: input.organizationName,
      client,
      data: input.data,
      templateId: existing.templateId ?? undefined,
      templateVersion: current.templateVersion ?? undefined,
      customVariables: input.customVariables,
      builderSnapshot,
      fallbackBody: snapshot.body,
      strictSnapshot: input.strictSnapshot,
    });
    nextSnapshot = { ...snapshot, body: rendered.body };
    nextBuilderJson = rendered.builderJson;
  }

  await db.$transaction(async (tx) => {
    const claimed = await tx.contract.updateMany({
      where: {
        id: existing.id,
        organizationId: input.organizationId,
        status: "DRAFT",
        deletedAt: null,
      },
      data: {
        clientId: client.id,
        title: snapshot.title,
        description: snapshot.description,
        valueCents: snapshot.valueCents,
        currency: snapshot.currency,
        startDate: snapshot.startDate,
        endDate: snapshot.endDate,
        paymentTerms: snapshot.paymentTerms,
      },
    });
    if (claimed.count !== 1) {
      throw new ConflictError("Only draft contracts can be edited.", "CONTRACT_IMMUTABLE");
    }
    const versionClaim = await tx.contractVersion.updateMany({
      where: {
        id: current.id,
        isImmutable: false,
        isSignedSnapshot: false,
      },
      data: { ...nextSnapshot, builderJson: nextBuilderJson },
    });
    if (versionClaim.count !== 1) {
      throw new ConflictError("This version can no longer be changed.", "CONTRACT_IMMUTABLE");
    }
  });

  await writeAuditLog(
    {
      organizationId: input.organizationId,
      actorUserId: input.actorUserId,
      action: "contract.edited",
      entityType: "contract",
      entityId: existing.id,
      metadata: { title: snapshot.title, version: existing.currentVersion },
    },
    db,
  );

  return getContractForOrg(db, input);
}

export async function issueContract(
  db: PrismaClient,
  input: OrgScope & { actorUserId: string; contractId: string },
) {
  const existing = await getContractForOrg(db, input);
  if (!existing) {
    throw new NotFoundError("Contract not found.");
  }
  if (existing.status !== "DRAFT") {
    throw new ConflictError("Only draft contracts can be issued.", "CONTRACT_IMMUTABLE");
  }

  const current = await db.contractVersion.findFirst({
    where: {
      contractId: existing.id,
      version: existing.currentVersion,
      ...forOrganization(input.organizationId),
    },
  });
  if (!current) {
    throw new NotFoundError("Contract not found.");
  }

  const snapshot = parseBuilderSnapshotJson(current.builderJson);
  if (snapshot) {
    const validation = validateSnapshotForGenerate(snapshot);
    if (validation.error) {
      throw new ConflictError(validation.error);
    }
  }
  const unresolved = unresolvedTemplateTokens(current.body);
  if (unresolved.length > 0) {
    throw new ConflictError(
      `Replace unresolved fields before generating: ${unresolved.map((key) => `{{${key}}}`).join(", ")}.`,
    );
  }

  await db.$transaction(async (tx) => {
    const claimed = await tx.contract.updateMany({
      where: {
        id: existing.id,
        ...forOrganization(input.organizationId),
        status: "DRAFT",
        deletedAt: null,
      },
      data: { status: "ACTIVE", issuedAt: existing.issuedAt ?? new Date() },
    });
    if (claimed.count !== 1) {
      throw new ConflictError("Only draft contracts can be issued.", "CONTRACT_IMMUTABLE");
    }
    await tx.contractVersion.update({
      where: { id: current.id },
      data: { isImmutable: true },
    });
  });

  await writeAuditLog(
    {
      organizationId: input.organizationId,
      actorUserId: input.actorUserId,
      action: "contract.issued",
      entityType: "contract",
      entityId: existing.id,
      metadata: { version: existing.currentVersion },
    },
    db,
  );
  await notifyContractIssued(db, {
    organizationId: input.organizationId,
    contractId: existing.id,
    title: existing.title,
    version: existing.currentVersion,
    clientId: existing.clientId,
    clientName: existing.client?.name,
  });

  return getContractForOrg(db, input);
}

export async function reviseContract(
  db: PrismaClient,
  input: OrgScope & { actorUserId: string; contractId: string },
) {
  const existing = await getContractForOrg(db, input);
  if (!existing) {
    throw new NotFoundError("Contract not found.");
  }
  if (existing.status !== "ACTIVE") {
    throw new ConflictError("Only active contracts can start a new version.");
  }

  const current = await db.contractVersion.findFirst({
    where: {
      contractId: existing.id,
      version: existing.currentVersion,
      ...forOrganization(input.organizationId),
    },
  });
  if (!current) {
    throw new NotFoundError("Contract not found.");
  }

  const nextVersion = existing.currentVersion + 1;

  await db.$transaction(async (tx) => {
    await tx.contractVersion.update({
      where: { id: current.id },
      data: { isImmutable: true },
    });
    await tx.contractVersion.create({
      data: {
        organizationId: input.organizationId,
        contractId: existing.id,
        version: nextVersion,
        title: current.title,
        description: current.description,
        body: current.body,
        valueCents: current.valueCents,
        currency: current.currency,
        startDate: current.startDate,
        endDate: current.endDate,
        paymentTerms: current.paymentTerms,
        clientName: current.clientName,
        clientCompany: current.clientCompany,
        organizationName: current.organizationName,
        templateVersion: current.templateVersion,
        builderJson: current.builderJson,
        isImmutable: false,
        isSignedSnapshot: false,
      },
    });
    await tx.contract.update({
      where: { id: existing.id },
      data: { status: "DRAFT", currentVersion: nextVersion },
    });
  });

  await writeAuditLog(
    {
      organizationId: input.organizationId,
      actorUserId: input.actorUserId,
      action: "contract.version_created",
      entityType: "contract",
      entityId: existing.id,
      metadata: { version: nextVersion },
    },
    db,
  );

  return getContractForOrg(db, input);
}

export async function completeContract(
  db: PrismaClient,
  input: OrgScope & { actorUserId: string; contractId: string },
) {
  const existing = await getContractForOrg(db, input);
  if (!existing) {
    throw new NotFoundError("Contract not found.");
  }
  if (existing.status !== "ACTIVE") {
    throw new ConflictError("Only active contracts can be marked complete.");
  }

  await db.contract.update({
    where: { id: existing.id },
    data: { status: "COMPLETED", completedAt: new Date() },
  });

  await writeAuditLog(
    {
      organizationId: input.organizationId,
      actorUserId: input.actorUserId,
      action: "contract.completed",
      entityType: "contract",
      entityId: existing.id,
    },
    db,
  );

  return getContractForOrg(db, input);
}

export async function cancelContract(
  db: PrismaClient,
  input: OrgScope & { actorUserId: string; contractId: string },
) {
  const existing = await getContractForOrg(db, input);
  if (!existing) {
    throw new NotFoundError("Contract not found.");
  }
  if (existing.status !== "DRAFT" && existing.status !== "ACTIVE") {
    throw new ConflictError("This contract can no longer be cancelled.");
  }

  await db.contract.update({
    where: { id: existing.id },
    data: { status: "CANCELLED", cancelledAt: new Date() },
  });

  await writeAuditLog(
    {
      organizationId: input.organizationId,
      actorUserId: input.actorUserId,
      action: "contract.cancelled",
      entityType: "contract",
      entityId: existing.id,
    },
    db,
  );

  return getContractForOrg(db, input);
}

export async function listContractActivity(
  db: PrismaClient,
  input: OrgScope & { contractId: string },
) {
  const contract = await getContractForOrg(db, input);
  if (!contract) {
    return null;
  }

  return db.auditLog.findMany({
    where: {
      ...forOrganization(input.organizationId),
      entityType: "contract",
      entityId: contract.id,
    },
    orderBy: { createdAt: "desc" },
    take: 50,
    include: { actor: { select: { name: true } } },
  });
}
