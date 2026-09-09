import type { PrismaClient } from "@prisma/client";
import { authorizeApiRequest, type ApiAuthIdentity } from "@/server/api-auth";
import { ConflictError, NotFoundError } from "@/server/errors";
import {
  templateClauseInputSchema,
  templateInputSchema,
  templateVariableInputSchema,
  libraryInstallSchema,
} from "@/features/templates/schema";
import {
  addTemplateClause,
  addTemplateVariable,
  archiveTemplate,
  createTemplate,
  getTemplateDetailForOrg,
  getTemplateForOrg,
  installLibraryTemplateForOrg,
  listTemplates,
  publishTemplate,
  reviseTemplate,
  toPublicTemplate,
  updateDraftTemplate,
} from "@/features/templates/service";

export type AccessSession = ApiAuthIdentity;

const NOT_FOUND = "Template not found.";

function publicError(message: string) {
  return { error: message };
}

export async function handleListTemplates(
  db: PrismaClient,
  session: AccessSession | null,
  query: { q?: string; status?: string; page?: number },
) {
  const authz = await authorizeApiRequest(db, session, "templates:read");
  if (!authz.ok) return authz.response;
  const result = await listTemplates(db, {
    organizationId: authz.organizationId,
    q: query.q,
    status:
      query.status === "DRAFT" || query.status === "PUBLISHED" || query.status === "ARCHIVED"
        ? query.status
        : "all",
    page: query.page,
  });
  return {
    status: 200,
    body: {
      items: result.items.map(toPublicTemplate),
      total: result.total,
      page: result.page,
      pageCount: result.pageCount,
    },
  };
}

export async function handleGetTemplate(
  db: PrismaClient,
  session: AccessSession | null,
  templateId: string,
) {
  const authz = await authorizeApiRequest(db, session, "templates:read");
  if (!authz.ok) return authz.response;
  const template = await getTemplateDetailForOrg(db, {
    organizationId: authz.organizationId,
    templateId,
  });
  if (!template) {
    return { status: 404, body: publicError(NOT_FOUND) };
  }
  return { status: 200, body: { template: toPublicTemplate(template) } };
}

export async function handleInstallLibraryTemplate(
  db: PrismaClient,
  session: AccessSession | null,
  raw: Record<string, unknown>,
) {
  const authz = await authorizeApiRequest(db, session, "templates:write");
  if (!authz.ok) return authz.response;
  const parsed = libraryInstallSchema.safeParse(raw);
  if (!parsed.success) {
    return { status: 400, body: publicError("Choose a library template.") };
  }
  try {
    const installed = await installLibraryTemplateForOrg(db, {
      organizationId: authz.organizationId,
      actorUserId: authz.userId,
      sourceKey: parsed.data.sourceKey,
    });
    return { status: installed.reused ? 200 : 201, body: { template: installed } };
  } catch (error) {
    return mapWriteError(error);
  }
}

export async function handleCreateTemplate(
  db: PrismaClient,
  session: AccessSession | null,
  raw: Record<string, unknown>,
) {
  const authz = await authorizeApiRequest(db, session, "templates:write");
  if (!authz.ok) return authz.response;
  const parsed = templateInputSchema.safeParse(raw);
  if (!parsed.success) {
    return { status: 400, body: publicError("Check the template details and try again.") };
  }
  const template = await createTemplate(db, {
    organizationId: authz.organizationId,
    actorUserId: authz.userId,
    data: parsed.data,
  });
  return { status: 201, body: { template: toPublicTemplate(template) } };
}

export async function handleUpdateTemplate(
  db: PrismaClient,
  session: AccessSession | null,
  templateId: string,
  raw: Record<string, unknown>,
) {
  const authz = await authorizeApiRequest(db, session, "templates:write");
  if (!authz.ok) return authz.response;
  const parsed = templateInputSchema.safeParse(raw);
  if (!parsed.success) {
    return { status: 400, body: publicError("Check the template details and try again.") };
  }
  const existing = await getTemplateForOrg(db, {
    organizationId: authz.organizationId,
    templateId,
  });
  if (!existing) {
    return { status: 404, body: publicError(NOT_FOUND) };
  }
  try {
    const template = await updateDraftTemplate(db, {
      organizationId: authz.organizationId,
      actorUserId: authz.userId,
      templateId,
      data: parsed.data,
    });
    return { status: 200, body: { template: toPublicTemplate(template) } };
  } catch (error) {
    return mapWriteError(error);
  }
}

export async function handlePublishTemplate(
  db: PrismaClient,
  session: AccessSession | null,
  templateId: string,
) {
  return runLifecycle(db, session, templateId, publishTemplate);
}

export async function handleReviseTemplate(
  db: PrismaClient,
  session: AccessSession | null,
  templateId: string,
) {
  return runLifecycle(db, session, templateId, reviseTemplate);
}

export async function handleArchiveTemplate(
  db: PrismaClient,
  session: AccessSession | null,
  templateId: string,
) {
  return runLifecycle(db, session, templateId, archiveTemplate);
}

export async function handleAddTemplateVariable(
  db: PrismaClient,
  session: AccessSession | null,
  templateId: string,
  raw: Record<string, unknown>,
) {
  const authz = await authorizeApiRequest(db, session, "templates:write");
  if (!authz.ok) return authz.response;
  const parsed = templateVariableInputSchema.safeParse({
    ...raw,
    required: raw.required === true || raw.required === "on" || raw.required === "true",
  });
  if (!parsed.success) {
    return { status: 400, body: publicError("Check the variable details and try again.") };
  }
  const existing = await getTemplateForOrg(db, {
    organizationId: authz.organizationId,
    templateId,
  });
  if (!existing) {
    return { status: 404, body: publicError(NOT_FOUND) };
  }
  try {
    await addTemplateVariable(db, {
      organizationId: authz.organizationId,
      actorUserId: authz.userId,
      templateId,
      data: parsed.data,
    });
    const template = await getTemplateDetailForOrg(db, {
      organizationId: authz.organizationId,
      templateId,
    });
    return { status: 201, body: { template: template ? toPublicTemplate(template) : null } };
  } catch (error) {
    return mapWriteError(error);
  }
}

export async function handleAddTemplateClause(
  db: PrismaClient,
  session: AccessSession | null,
  templateId: string,
  raw: Record<string, unknown>,
) {
  const authz = await authorizeApiRequest(db, session, "templates:write");
  if (!authz.ok) return authz.response;
  const parsed = templateClauseInputSchema.safeParse({
    ...raw,
    isRequired:
      raw.isRequired === undefined
        ? true
        : raw.isRequired === true || raw.isRequired === "on" || raw.isRequired === "true",
  });
  if (!parsed.success) {
    return { status: 400, body: publicError("Check the clause details and try again.") };
  }
  const existing = await getTemplateForOrg(db, {
    organizationId: authz.organizationId,
    templateId,
  });
  if (!existing) {
    return { status: 404, body: publicError(NOT_FOUND) };
  }
  try {
    await addTemplateClause(db, {
      organizationId: authz.organizationId,
      actorUserId: authz.userId,
      templateId,
      data: parsed.data,
    });
    const template = await getTemplateDetailForOrg(db, {
      organizationId: authz.organizationId,
      templateId,
    });
    return { status: 201, body: { template: template ? toPublicTemplate(template) : null } };
  } catch (error) {
    return mapWriteError(error);
  }
}

async function runLifecycle(
  db: PrismaClient,
  session: AccessSession | null,
  templateId: string,
  action: typeof publishTemplate | typeof reviseTemplate | typeof archiveTemplate,
) {
  const authz = await authorizeApiRequest(db, session, "templates:write");
  if (!authz.ok) return authz.response;
  const existing = await getTemplateForOrg(db, {
    organizationId: authz.organizationId,
    templateId,
  });
  if (!existing) {
    return { status: 404, body: publicError(NOT_FOUND) };
  }
  try {
    const template = await action(db, {
      organizationId: authz.organizationId,
      actorUserId: authz.userId,
      templateId,
    });
    return { status: 200, body: { template: toPublicTemplate(template) } };
  } catch (error) {
    return mapWriteError(error);
  }
}

function mapWriteError(error: unknown) {
  if (error instanceof NotFoundError) {
    return { status: 404, body: publicError(error.message) };
  }
  if (error instanceof ConflictError) {
    return { status: 409, body: publicError(error.message) };
  }
  return { status: 400, body: publicError("Unable to update the template right now. Please try again.") };
}

export function responseLeaksTemplate(body: unknown, secret: string) {
  return JSON.stringify(body).includes(secret);
}
