"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { fieldErrorsFrom, type FormState } from "@/lib/form-state";
import { userFacingError } from "@/lib/errors";
import { AuthorizationError, requirePermission } from "@/server/session";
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
  installLibraryTemplateForOrg,
  publishTemplate,
  reviseTemplate,
  updateDraftTemplate,
} from "@/features/templates/service";

function clean(value: FormDataEntryValue | null) {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  return trimmed || undefined;
}

function formObject(formData: FormData) {
  return {
    name: clean(formData.get("name")),
    description: clean(formData.get("description")),
    category: clean(formData.get("category")),
    jurisdiction: clean(formData.get("jurisdiction")),
    body: clean(formData.get("body")),
  };
}

function isRedirect(error: unknown) {
  return (
    typeof error === "object" &&
    error !== null &&
    "digest" in error &&
    typeof error.digest === "string" &&
    error.digest.startsWith("NEXT_REDIRECT")
  );
}

function revalidateTemplate(templateId: string) {
  revalidatePath("/templates");
  revalidatePath(`/templates/${templateId}`);
  revalidatePath(`/templates/${templateId}/edit`);
}

export async function installLibraryTemplateAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  try {
    const context = await requirePermission("templates:write");
    const parsed = libraryInstallSchema.safeParse({ sourceKey: clean(formData.get("sourceKey")) });
    if (!parsed.success) return fieldErrorsFrom(parsed.error);

    const installed = await installLibraryTemplateForOrg(db, {
      organizationId: context.organizationId,
      actorUserId: context.userId,
      sourceKey: parsed.data.sourceKey,
    });
    revalidatePath("/templates");
    revalidatePath("/contracts/new");
    redirect(
      `/contracts/new?step=parties&templateId=${encodeURIComponent(installed.templateId)}&templateVersion=${installed.templateVersion}`,
    );
  } catch (error) {
    if (
      error instanceof AuthorizationError ||
      error instanceof NotFoundError ||
      error instanceof ConflictError
    ) {
      return { error: error.message };
    }
    if (isRedirect(error)) throw error;
    return { error: userFacingError(error, "Unable to use the template right now. Please try again.") };
  }
}

export async function createTemplateAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  try {
    const context = await requirePermission("templates:write");
    const parsed = templateInputSchema.safeParse(formObject(formData));
    if (!parsed.success) return fieldErrorsFrom(parsed.error);

    const template = await createTemplate(db, {
      organizationId: context.organizationId,
      actorUserId: context.userId,
      data: parsed.data,
    });
    redirect(`/templates/${template.id}`);
  } catch (error) {
    if (
      error instanceof AuthorizationError ||
      error instanceof NotFoundError ||
      error instanceof ConflictError
    ) {
      return { error: error.message };
    }
    if (isRedirect(error)) throw error;
    return { error: userFacingError(error, "Unable to create the template right now. Please try again.") };
  }
}

export async function updateDraftTemplateAction(
  templateId: string,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  try {
    const context = await requirePermission("templates:write");
    const parsed = templateInputSchema.safeParse(formObject(formData));
    if (!parsed.success) return fieldErrorsFrom(parsed.error);

    await updateDraftTemplate(db, {
      organizationId: context.organizationId,
      actorUserId: context.userId,
      templateId,
      data: parsed.data,
    });
    revalidateTemplate(templateId);
    redirect(`/templates/${templateId}`);
  } catch (error) {
    if (
      error instanceof AuthorizationError ||
      error instanceof NotFoundError ||
      error instanceof ConflictError
    ) {
      return { error: error.message };
    }
    if (isRedirect(error)) throw error;
    return { error: userFacingError(error, "Unable to save the template right now. Please try again.") };
  }
}

async function runLifecycleAction(
  templateId: string,
  action: typeof publishTemplate,
  fallback: string,
): Promise<FormState> {
  try {
    const context = await requirePermission("templates:write");
    await action(db, {
      organizationId: context.organizationId,
      actorUserId: context.userId,
      templateId,
    });
    revalidateTemplate(templateId);
    return {};
  } catch (error) {
    if (
      error instanceof AuthorizationError ||
      error instanceof NotFoundError ||
      error instanceof ConflictError
    ) {
      return { error: error.message };
    }
    return { error: userFacingError(error, fallback) };
  }
}

export async function publishTemplateAction(
  templateId: string,
  prev: FormState,
  formData: FormData,
): Promise<FormState> {
  void prev;
  void formData;
  return runLifecycleAction(
    templateId,
    publishTemplate,
    "Unable to publish the template right now. Please try again.",
  );
}

export async function reviseTemplateAction(
  templateId: string,
  prev: FormState,
  formData: FormData,
): Promise<FormState> {
  void prev;
  void formData;
  return runLifecycleAction(
    templateId,
    reviseTemplate,
    "Unable to create a new version right now. Please try again.",
  );
}

export async function archiveTemplateAction(
  templateId: string,
  prev: FormState,
  formData: FormData,
): Promise<FormState> {
  void prev;
  void formData;
  return runLifecycleAction(
    templateId,
    archiveTemplate,
    "Unable to archive the template right now. Please try again.",
  );
}

export async function addTemplateVariableAction(
  templateId: string,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  try {
    const context = await requirePermission("templates:write");
    const parsed = templateVariableInputSchema.safeParse({
      key: clean(formData.get("key")),
      label: clean(formData.get("label")),
      source: clean(formData.get("source")),
      path: clean(formData.get("path")),
      defaultValue: clean(formData.get("defaultValue")),
      required: formData.get("required") === "on",
    });
    if (!parsed.success) return fieldErrorsFrom(parsed.error);

    await addTemplateVariable(db, {
      organizationId: context.organizationId,
      actorUserId: context.userId,
      templateId,
      data: parsed.data,
    });
    revalidateTemplate(templateId);
    return {};
  } catch (error) {
    if (
      error instanceof AuthorizationError ||
      error instanceof NotFoundError ||
      error instanceof ConflictError
    ) {
      return { error: error.message };
    }
    return { error: userFacingError(error, "Unable to add the variable right now. Please try again.") };
  }
}

export async function addTemplateClauseAction(
  templateId: string,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  try {
    const context = await requirePermission("templates:write");
    const parsed = templateClauseInputSchema.safeParse({
      key: clean(formData.get("key")),
      title: clean(formData.get("title")),
      body: clean(formData.get("body")),
      isRequired: formData.get("isRequired") === "on",
    });
    if (!parsed.success) return fieldErrorsFrom(parsed.error);

    await addTemplateClause(db, {
      organizationId: context.organizationId,
      actorUserId: context.userId,
      templateId,
      data: parsed.data,
    });
    revalidateTemplate(templateId);
    return {};
  } catch (error) {
    if (
      error instanceof AuthorizationError ||
      error instanceof NotFoundError ||
      error instanceof ConflictError
    ) {
      return { error: error.message };
    }
    return { error: userFacingError(error, "Unable to add the clause right now. Please try again.") };
  }
}
