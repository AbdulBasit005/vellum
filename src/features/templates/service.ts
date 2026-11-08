import type { Prisma, PrismaClient } from "@prisma/client";
import { containsInsensitive } from "@/lib/search";
import { writeAuditLog } from "@/server/audit";
import { ConflictError, NotFoundError } from "@/server/errors";
import { forOrganization } from "@/server/tenant";
import {
  PAGE_SIZE,
  type TemplateClauseInput,
  type TemplateInput,
  type TemplateStatus,
  type TemplateVariableInput,
} from "@/features/templates/schema";
import { slugifyVariableKey, extractVariableKeys, BUILTIN_VARIABLES } from "@/features/templates/variables";
import { getLibraryTemplate, isLibraryKey } from "@/features/templates/library";
import { clausesForSavedTemplate, composeSnapshotBody, type ContractBuilderSnapshot } from "@/features/contracts/builder";

type OrgScope = { organizationId: string };

function templateScope(organizationId: string, templateId: string) {
  return {
    id: templateId,
    ...forOrganization(organizationId),
    deletedAt: null,
  };
}

export function toPublicTemplate<T extends { organizationId: string }>(template: T) {
  return template;
}

export async function listTemplates(
  db: PrismaClient,
  input: OrgScope & { q?: string; status?: "all" | TemplateStatus; page?: number },
) {
  const page = input.page ?? 1;
  const q = input.q?.trim() ?? "";
  const where: Prisma.TemplateWhereInput = {
    ...forOrganization(input.organizationId),
    deletedAt: null,
  };
  if (input.status && input.status !== "all") {
    where.status = input.status;
  }
  if (q) {
    where.OR = [
      { name: containsInsensitive(q) },
      { category: containsInsensitive(q) },
      { jurisdiction: containsInsensitive(q) },
    ];
  }

  const [total, items] = await Promise.all([
    db.template.count({ where }),
    db.template.findMany({
      where,
      orderBy: { updatedAt: "desc" },
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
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

export async function listPublishedTemplatesForSelect(db: PrismaClient, input: OrgScope) {
  const items = await db.template.findMany({
    where: {
      ...forOrganization(input.organizationId),
      deletedAt: null,
      NOT: { status: "ARCHIVED" },
      versions: { some: { isImmutable: true } },
    },
    orderBy: { name: "asc" },
    take: 200,
    select: {
      id: true,
      name: true,
      category: true,
      versions: {
        where: { isImmutable: true },
        orderBy: { version: "desc" },
        take: 1,
        select: { version: true },
      },
    },
  });

  return items.map((item) => ({
    id: item.id,
    name: item.name,
    category: item.category,
    publishedVersion: item.versions[0]?.version ?? 1,
  }));
}

export async function getTemplateForOrg(db: PrismaClient, input: OrgScope & { templateId: string }) {
  return db.template.findFirst({
    where: templateScope(input.organizationId, input.templateId),
  });
}

async function requireTemplate(db: PrismaClient, input: OrgScope & { templateId: string }) {
  const template = await getTemplateForOrg(db, input);
  if (!template) throw new NotFoundError("Template not found.");
  return template;
}

export async function getTemplateDetailForOrg(
  db: PrismaClient,
  input: OrgScope & { templateId: string },
) {
  return db.template.findFirst({
    where: templateScope(input.organizationId, input.templateId),
    include: {
      versions: { orderBy: { version: "desc" } },
      variables: { orderBy: { sortOrder: "asc" } },
      clauses: { orderBy: { sortOrder: "asc" } },
    },
  });
}

export async function getPublishedTemplateForOrg(
  db: PrismaClient,
  input: OrgScope & { templateId: string; version?: number },
) {
  const template = await db.template.findFirst({
    where: {
      ...templateScope(input.organizationId, input.templateId),
      NOT: { status: "ARCHIVED" },
    },
    include: {
      versions: {
        where: {
          isImmutable: true,
          ...(input.version ? { version: input.version } : {}),
        },
        orderBy: { version: "desc" },
        take: 1,
        include: {
          variables: { orderBy: { sortOrder: "asc" } },
          clauses: { orderBy: { sortOrder: "asc" } },
        },
      },
    },
  });
  if (!template || template.versions.length === 0) {
    return null;
  }
  return {
    ...template,
    publishedVersion: template.versions[0],
  };
}

export async function listImmutableTemplateVersionsForOrg(
  db: PrismaClient,
  input: OrgScope & { templateId: string },
) {
  const template = await db.template.findFirst({
    where: {
      ...templateScope(input.organizationId, input.templateId),
      NOT: { status: "ARCHIVED" },
    },
    select: {
      id: true,
      name: true,
      versions: {
        where: { isImmutable: true },
        orderBy: { version: "desc" },
        select: { version: true, name: true, generatedAt: true },
      },
    },
  });
  if (!template) return null;
  return template;
}

async function currentDraftVersion(db: PrismaClient, organizationId: string, templateId: string, version: number) {
  const current = await db.templateVersion.findFirst({
    where: { templateId, version, ...forOrganization(organizationId) },
  });
  if (!current) {
    throw new NotFoundError("Template not found.");
  }
  if (current.isImmutable) {
    throw new ConflictError("This template version can no longer be changed.", "TEMPLATE_IMMUTABLE");
  }
  return current;
}

export async function createTemplate(
  db: PrismaClient,
  input: OrgScope & { actorUserId: string; data: TemplateInput },
) {
  const template = await db.$transaction(async (tx) => {
    const created = await tx.template.create({
      data: {
        organizationId: input.organizationId,
        name: input.data.name,
        description: input.data.description ?? null,
        category: input.data.category ?? null,
        jurisdiction: input.data.jurisdiction ?? null,
        status: "DRAFT",
        currentVersion: 1,
        version: 1,
        body: input.data.body ?? "",
        isPublished: false,
      },
    });
    await tx.templateVersion.create({
      data: {
        organizationId: input.organizationId,
        templateId: created.id,
        version: 1,
        name: created.name,
        description: created.description,
        category: created.category,
        jurisdiction: created.jurisdiction,
        body: created.body,
        isImmutable: false,
      },
    });
    return created;
  });

  await writeAuditLog(
    {
      organizationId: input.organizationId,
      actorUserId: input.actorUserId,
      action: "template.created",
      entityType: "template",
      entityId: template.id,
      metadata: { name: template.name, version: 1 },
    },
    db,
  );
  return template;
}

export async function updateDraftTemplate(
  db: PrismaClient,
  input: OrgScope & { actorUserId: string; templateId: string; data: TemplateInput },
) {
  const existing = await getTemplateForOrg(db, input);
  if (!existing) throw new NotFoundError("Template not found.");
  if (existing.status !== "DRAFT") {
    throw new ConflictError("Only draft templates can be edited.", "TEMPLATE_IMMUTABLE");
  }
  const current = await currentDraftVersion(db, input.organizationId, existing.id, existing.currentVersion);

  await db.$transaction(async (tx) => {
    await tx.template.update({
      where: { id: existing.id },
      data: {
        name: input.data.name,
        description: input.data.description ?? null,
        category: input.data.category ?? null,
        jurisdiction: input.data.jurisdiction ?? null,
        body: input.data.body ?? "",
        version: existing.currentVersion,
      },
    });
    await tx.templateVersion.update({
      where: { id: current.id },
      data: {
        name: input.data.name,
        description: input.data.description ?? null,
        category: input.data.category ?? null,
        jurisdiction: input.data.jurisdiction ?? null,
        body: input.data.body ?? "",
      },
    });
  });

  await writeAuditLog(
    {
      organizationId: input.organizationId,
      actorUserId: input.actorUserId,
      action: "template.edited",
      entityType: "template",
      entityId: existing.id,
      metadata: { version: existing.currentVersion },
    },
    db,
  );
  const updated = await getTemplateForOrg(db, input);
  if (!updated) throw new NotFoundError("Template not found.");
  return updated;
}

export async function publishTemplate(
  db: PrismaClient,
  input: OrgScope & { actorUserId: string; templateId: string },
) {
  const existing = await getTemplateForOrg(db, input);
  if (!existing) throw new NotFoundError("Template not found.");
  if (existing.status !== "DRAFT") {
    throw new ConflictError("Only draft templates can be published.");
  }
  const current = await db.templateVersion.findFirst({
    where: {
      templateId: existing.id,
      version: existing.currentVersion,
      ...forOrganization(input.organizationId),
    },
  });
  if (!current) throw new NotFoundError("Template not found.");

  await db.$transaction(async (tx) => {
    await tx.template.update({
      where: { id: existing.id },
      data: { status: "PUBLISHED", isPublished: true, version: existing.currentVersion },
    });
    await tx.templateVersion.update({
      where: { id: current.id },
      data: { isImmutable: true },
    });
  });

  await writeAuditLog(
    {
      organizationId: input.organizationId,
      actorUserId: input.actorUserId,
      action: "template.published",
      entityType: "template",
      entityId: existing.id,
      metadata: { version: existing.currentVersion },
    },
    db,
  );
  return requireTemplate(db, input);
}

export async function reviseTemplate(
  db: PrismaClient,
  input: OrgScope & { actorUserId: string; templateId: string },
) {
  const existing = await getTemplateDetailForOrg(db, input);
  if (!existing) throw new NotFoundError("Template not found.");
  if (existing.status !== "PUBLISHED") {
    throw new ConflictError("Only published templates can start a new version.");
  }
  const current = existing.versions.find((version) => version.version === existing.currentVersion);
  if (!current) throw new NotFoundError("Template not found.");
  const nextVersion = existing.currentVersion + 1;

  const currentVars = existing.variables.filter((item) => item.templateVersionId === current.id);
  const currentClauses = existing.clauses.filter((item) => item.templateVersionId === current.id);

  await db.$transaction(async (tx) => {
    await tx.templateVersion.update({
      where: { id: current.id },
      data: { isImmutable: true },
    });
    const created = await tx.templateVersion.create({
      data: {
        organizationId: input.organizationId,
        templateId: existing.id,
        version: nextVersion,
        name: current.name,
        description: current.description,
        category: current.category,
        jurisdiction: current.jurisdiction,
        body: current.body,
        isImmutable: false,
      },
    });
    if (currentVars.length) {
      await tx.templateVariable.createMany({
        data: currentVars.map((variable, index) => ({
          organizationId: input.organizationId,
          templateId: existing.id,
          templateVersionId: created.id,
          key: variable.key,
          label: variable.label,
          source: variable.source,
          path: variable.path,
          defaultValue: variable.defaultValue,
          required: variable.required,
          sortOrder: index,
        })),
      });
    }
    if (currentClauses.length) {
      await tx.templateClause.createMany({
        data: currentClauses.map((clause, index) => ({
          organizationId: input.organizationId,
          templateId: existing.id,
          templateVersionId: created.id,
          key: clause.key,
          title: clause.title,
          body: clause.body,
          isRequired: clause.isRequired,
          sortOrder: index,
        })),
      });
    }
    await tx.template.update({
      where: { id: existing.id },
      data: {
        status: "DRAFT",
        isPublished: false,
        currentVersion: nextVersion,
        version: nextVersion,
        body: current.body,
        name: current.name,
      },
    });
  });

  await writeAuditLog(
    {
      organizationId: input.organizationId,
      actorUserId: input.actorUserId,
      action: "template.version_created",
      entityType: "template",
      entityId: existing.id,
      metadata: { version: nextVersion },
    },
    db,
  );
  return requireTemplate(db, input);
}

export async function archiveTemplate(
  db: PrismaClient,
  input: OrgScope & { actorUserId: string; templateId: string },
) {
  const existing = await getTemplateForOrg(db, input);
  if (!existing) throw new NotFoundError("Template not found.");
  if (existing.status === "ARCHIVED") {
    throw new ConflictError("This template is already archived.");
  }
  await db.template.update({
    where: { id: existing.id },
    data: { status: "ARCHIVED", isPublished: false },
  });
  await writeAuditLog(
    {
      organizationId: input.organizationId,
      actorUserId: input.actorUserId,
      action: "template.archived",
      entityType: "template",
      entityId: existing.id,
    },
    db,
  );
  return requireTemplate(db, input);
}

export async function addTemplateVariable(
  db: PrismaClient,
  input: OrgScope & { actorUserId: string; templateId: string; data: TemplateVariableInput },
) {
  const existing = await getTemplateForOrg(db, input);
  if (!existing) throw new NotFoundError("Template not found.");
  if (existing.status !== "DRAFT") {
    throw new ConflictError("Only draft templates can be edited.", "TEMPLATE_IMMUTABLE");
  }
  const current = await currentDraftVersion(db, input.organizationId, existing.id, existing.currentVersion);
  const key = slugifyVariableKey(input.data.key);
  const count = await db.templateVariable.count({ where: { templateVersionId: current.id } });

  try {
    await db.templateVariable.create({
      data: {
        organizationId: input.organizationId,
        templateId: existing.id,
        templateVersionId: current.id,
        key,
        label: input.data.label,
        source: input.data.source,
        path: input.data.path ?? null,
        defaultValue: input.data.defaultValue ?? null,
        required: Boolean(input.data.required),
        sortOrder: count,
      },
    });
  } catch {
    throw new ConflictError("A variable with that key already exists on this version.");
  }

  await writeAuditLog(
    {
      organizationId: input.organizationId,
      actorUserId: input.actorUserId,
      action: "template.variable_added",
      entityType: "template",
      entityId: existing.id,
      metadata: { key },
    },
    db,
  );
}

export async function addTemplateClause(
  db: PrismaClient,
  input: OrgScope & { actorUserId: string; templateId: string; data: TemplateClauseInput },
) {
  const existing = await getTemplateForOrg(db, input);
  if (!existing) throw new NotFoundError("Template not found.");
  if (existing.status !== "DRAFT") {
    throw new ConflictError("Only draft templates can be edited.", "TEMPLATE_IMMUTABLE");
  }
  const current = await currentDraftVersion(db, input.organizationId, existing.id, existing.currentVersion);
  const key = slugifyVariableKey(input.data.key);
  const count = await db.templateClause.count({ where: { templateVersionId: current.id } });

  try {
    await db.templateClause.create({
      data: {
        organizationId: input.organizationId,
        templateId: existing.id,
        templateVersionId: current.id,
        key,
        title: input.data.title,
        body: input.data.body,
        isRequired: input.data.isRequired ?? true,
        sortOrder: count,
      },
    });
  } catch {
    throw new ConflictError("A clause with that key already exists on this version.");
  }

  await writeAuditLog(
    {
      organizationId: input.organizationId,
      actorUserId: input.actorUserId,
      action: "template.clause_added",
      entityType: "template",
      entityId: existing.id,
      metadata: { key },
    },
    db,
  );
}

export async function listTemplateActivity(
  db: PrismaClient,
  input: OrgScope & { templateId: string },
) {
  const template = await getTemplateForOrg(db, input);
  if (!template) return null;
  return db.auditLog.findMany({
    where: {
      ...forOrganization(input.organizationId),
      entityType: "template",
      entityId: template.id,
    },
    orderBy: { createdAt: "desc" },
    take: 50,
    include: { actor: { select: { name: true } } },
  });
}

export type InstalledLibraryTemplate = {
  reused: boolean;
  templateId: string;
  templateVersion: number;
  name: string;
};

function isUniqueConstraint(error: unknown) {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: string }).code === "P2002"
  );
}

async function existingLibraryCopy(
  db: PrismaClient,
  input: OrgScope & { sourceKey: string },
) {
  return db.template.findFirst({
    where: {
      ...forOrganization(input.organizationId),
      sourceKey: input.sourceKey,
      deletedAt: null,
    },
  });
}

export async function installLibraryTemplateForOrg(
  db: PrismaClient,
  input: OrgScope & { actorUserId: string; sourceKey: string },
): Promise<InstalledLibraryTemplate> {
  if (!isLibraryKey(input.sourceKey)) {
    throw new NotFoundError("Template not found.");
  }

  const existing = await existingLibraryCopy(db, input);
  if (existing) {
    const published = await getPublishedTemplateForOrg(db, {
      organizationId: input.organizationId,
      templateId: existing.id,
    });
    if (!published) {
      throw new ConflictError("This library template is already in your organization but is not available to use.");
    }
    return {
      reused: true,
      templateId: published.id,
      templateVersion: published.publishedVersion.version,
      name: published.name,
    };
  }

  const catalog = getLibraryTemplate(input.sourceKey);

  try {
    const template = await db.$transaction(async (tx) => {
      const created = await tx.template.create({
        data: {
          organizationId: input.organizationId,
          name: catalog.name,
          description: catalog.description,
          category: catalog.category,
          jurisdiction: catalog.jurisdiction,
          status: "PUBLISHED",
          currentVersion: 1,
          version: 1,
          body: catalog.body,
          isPublished: true,
          sourceKey: catalog.key,
          sourceVersion: catalog.version,
        },
      });
      const versionRow = await tx.templateVersion.create({
        data: {
          organizationId: input.organizationId,
          templateId: created.id,
          version: 1,
          name: catalog.name,
          description: catalog.description,
          category: catalog.category,
          jurisdiction: catalog.jurisdiction,
          body: catalog.body,
          isImmutable: true,
        },
      });
      if (catalog.variables.length) {
        await tx.templateVariable.createMany({
          data: catalog.variables.map((variable, index) => ({
            organizationId: input.organizationId,
            templateId: created.id,
            templateVersionId: versionRow.id,
            key: variable.key,
            label: variable.label,
            source: variable.source,
            defaultValue: variable.defaultValue,
            required: variable.required,
            sortOrder: index,
          })),
        });
      }
      if (catalog.clauses.length) {
        await tx.templateClause.createMany({
          data: catalog.clauses.map((clause, index) => ({
            organizationId: input.organizationId,
            templateId: created.id,
            templateVersionId: versionRow.id,
            key: clause.key,
            title: clause.title,
            body: clause.body,
            isRequired: clause.isRequired,
            sortOrder: index,
          })),
        });
      }
      return created;
    });

    await writeAuditLog(
      {
        organizationId: input.organizationId,
        actorUserId: input.actorUserId,
        action: "template.created",
        entityType: "template",
        entityId: template.id,
        metadata: { name: template.name, version: 1, sourceKey: catalog.key },
      },
      db,
    );
    await writeAuditLog(
      {
        organizationId: input.organizationId,
        actorUserId: input.actorUserId,
        action: "template.published",
        entityType: "template",
        entityId: template.id,
        metadata: { version: 1, sourceKey: catalog.key },
      },
      db,
    );

    return {
      reused: false,
      templateId: template.id,
      templateVersion: 1,
      name: template.name,
    };
  } catch (error) {
    if (!isUniqueConstraint(error)) throw error;
    const raced = await existingLibraryCopy(db, input);
    if (!raced) throw error;
    const published = await getPublishedTemplateForOrg(db, {
      organizationId: input.organizationId,
      templateId: raced.id,
    });
    if (!published) {
      throw new ConflictError("This library template is already in your organization but is not available to use.");
    }
    return {
      reused: true,
      templateId: published.id,
      templateVersion: published.publishedVersion.version,
      name: published.name,
    };
  }
}

export async function createPublishedTemplateFromBuilder(
  db: PrismaClient,
  input: OrgScope & {
    actorUserId: string;
    name: string;
    description?: string;
    snapshot: ContractBuilderSnapshot;
  },
) {
  const clauses = clausesForSavedTemplate(input.snapshot);
  if (clauses.length === 0) {
    throw new ConflictError("Enable at least one clause before saving a template.");
  }
  const preamble = input.snapshot.preamble.trim();
  const composed = composeSnapshotBody({
    ...input.snapshot,
    extraParties: [],
  });
  const usedKeys = extractVariableKeys(composed);
  const builtinKeys = new Set(BUILTIN_VARIABLES.map((variable) => variable.key));
  const customKeys = usedKeys.filter((key) => !builtinKeys.has(key));

  const template = await db.$transaction(async (tx) => {
    const created = await tx.template.create({
      data: {
        organizationId: input.organizationId,
        name: input.name,
        description: input.description ?? null,
        category: "Custom",
        status: "PUBLISHED",
        currentVersion: 1,
        version: 1,
        body: preamble,
        isPublished: true,
      },
    });
    const versionRow = await tx.templateVersion.create({
      data: {
        organizationId: input.organizationId,
        templateId: created.id,
        version: 1,
        name: created.name,
        description: created.description,
        category: created.category,
        jurisdiction: created.jurisdiction,
        body: preamble,
        isImmutable: true,
      },
    });
    if (customKeys.length) {
      await tx.templateVariable.createMany({
        data: customKeys.map((key, index) => ({
          organizationId: input.organizationId,
          templateId: created.id,
          templateVersionId: versionRow.id,
          key,
          label: key,
          source: "CUSTOM",
          defaultValue: input.snapshot.customVariables[key] || null,
          required: false,
          sortOrder: index,
        })),
      });
    }
    await tx.templateClause.createMany({
      data: clauses.map((clause, index) => ({
        organizationId: input.organizationId,
        templateId: created.id,
        templateVersionId: versionRow.id,
        key: clause.key,
        title: clause.title,
        body: clause.body,
        isRequired: false,
        sortOrder: index,
      })),
    });
    return created;
  });

  await writeAuditLog(
    {
      organizationId: input.organizationId,
      actorUserId: input.actorUserId,
      action: "template.created",
      entityType: "template",
      entityId: template.id,
      metadata: { name: template.name, version: 1, source: "contract-builder" },
    },
    db,
  );
  await writeAuditLog(
    {
      organizationId: input.organizationId,
      actorUserId: input.actorUserId,
      action: "template.published",
      entityType: "template",
      entityId: template.id,
      metadata: { version: 1, source: "contract-builder" },
    },
    db,
  );

  return {
    templateId: template.id,
    templateVersion: 1,
    name: template.name,
  };
}
