"use server";

import { revalidateWorkspace } from "@/lib/revalidate-workspace";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { fieldErrorsFrom, type FormState } from "@/lib/form-state";
import { userFacingError } from "@/lib/errors";
import { AuthorizationError } from "@/server/session";
import { ConflictError, NotFoundError } from "@/server/errors";
import { requirePermission } from "@/server/session";
import {
  assertEntitlement,
  EntitlementDeniedError,
  OrganizationRestrictedError,
} from "@/server/billing/access";
import { contractInputSchema, customClausesInputSchema } from "@/features/contracts/schema";
import { parseBuilderSnapshot } from "@/features/contracts/builder";
import {
  cancelContract,
  completeContract,
  createContract,
  getContractDetailForOrg,
  issueContract,
  reviseContract,
  updateDraftContract,
} from "@/features/contracts/service";
import { createPublishedTemplateFromBuilder } from "@/features/templates/service";
import { parseBuilderSnapshotJson } from "@/features/contracts/builder";
import { saveTemplateFromBuilderSchema } from "@/features/templates/schema";

function clean(value: FormDataEntryValue | null) {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  return trimmed || undefined;
}

function formObject(formData: FormData) {
  return {
    clientId: clean(formData.get("clientId")),
    title: clean(formData.get("title")),
    description: clean(formData.get("description")),
    value: clean(formData.get("value")),
    currency: clean(formData.get("currency")),
    startDate: clean(formData.get("startDate")),
    endDate: clean(formData.get("endDate")),
    paymentTerms: clean(formData.get("paymentTerms")),
    body: clean(formData.get("body")),
  };
}

function parseBuilderSnapshotFromForm(formData: FormData) {
  const raw = formData.get("builderSnapshot");
  if (typeof raw !== "string" || !raw.trim()) return undefined;
  try {
    return parseBuilderSnapshot(JSON.parse(raw) as unknown) ?? undefined;
  } catch {
    return undefined;
  }
}

function parseCustomClausesFromForm(formData: FormData) {
  const titles = formData.getAll("customClauseTitle").filter((item): item is string => typeof item === "string");
  const bodies = formData.getAll("customClauseBody").filter((item): item is string => typeof item === "string");
  const raw = titles
    .map((title, index) => ({ title, body: bodies[index] ?? "" }))
    .filter((item) => item.title.trim() && item.body.trim());
  if (raw.length === 0) return undefined;
  const parsed = customClausesInputSchema.safeParse(raw);
  return parsed.success ? parsed.data : undefined;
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

export async function createContractAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  try {
    const context = await requirePermission("contracts:write");
    const parsed = contractInputSchema.safeParse(formObject(formData));
    if (!parsed.success) return fieldErrorsFrom(parsed.error);

    const customVariables: Record<string, string> = {};
    for (const [key, value] of formData.entries()) {
      if (key.startsWith("custom.") && typeof value === "string" && value.trim()) {
        customVariables[key.slice("custom.".length)] = value.trim();
      }
    }

    const versionRaw = clean(formData.get("templateVersion"));
    const pinnedVersion = versionRaw ? Number.parseInt(versionRaw, 10) : Number.NaN;

    const customClauses = parseCustomClausesFromForm(formData);
    const builderSnapshot = parseBuilderSnapshotFromForm(formData);
    const issueNow = formData.get("intent") === "issue";

    const contract = await createContract(db, {
      organizationId: context.organizationId,
      organizationName: context.organizationName,
      actorUserId: context.userId,
      data: parsed.data,
      templateId: clean(formData.get("templateId")),
      templateVersion: Number.isInteger(pinnedVersion) && pinnedVersion > 0 ? pinnedVersion : undefined,
      clauseKeys: formData
        .getAll("clauseKeys")
        .filter((item): item is string => typeof item === "string" && Boolean(item.trim())),
      customVariables: Object.keys(customVariables).length ? customVariables : undefined,
      customClauses,
      builderSnapshot,
      strictSnapshot: issueNow,
    });
    revalidateWorkspace(["/contracts"]);
    if (issueNow) {
      await issueContract(db, {
        organizationId: context.organizationId,
        actorUserId: context.userId,
        contractId: contract.id,
      });
    }
    redirect(`/contracts/${contract.id}`);
  } catch (error) {
    if (
      error instanceof AuthorizationError ||
      error instanceof NotFoundError ||
      error instanceof ConflictError
    ) {
      return { error: error.message };
    }
    if (isRedirect(error)) throw error;
    return { error: userFacingError(error, "Unable to create the contract right now. Please try again.") };
  }
}

export async function updateDraftContractAction(
  contractId: string,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  try {
    const context = await requirePermission("contracts:write");
    const parsed = contractInputSchema.safeParse(formObject(formData));
    if (!parsed.success) return fieldErrorsFrom(parsed.error);

    const customVariables: Record<string, string> = {};
    for (const [key, value] of formData.entries()) {
      if (key.startsWith("custom.") && typeof value === "string" && value.trim()) {
        customVariables[key.slice("custom.".length)] = value.trim();
      }
    }
    const builderSnapshot = parseBuilderSnapshotFromForm(formData);
    const issueNow = formData.get("intent") === "issue";

    await updateDraftContract(db, {
      organizationId: context.organizationId,
      organizationName: context.organizationName,
      actorUserId: context.userId,
      contractId,
      data: parsed.data,
      customVariables: Object.keys(customVariables).length ? customVariables : undefined,
      builderSnapshot,
      strictSnapshot: issueNow,
    });
    revalidateWorkspace([`/contracts/${contractId}`]);
    if (issueNow) {
      await issueContract(db, {
        organizationId: context.organizationId,
        actorUserId: context.userId,
        contractId,
      });
    }
    redirect(`/contracts/${contractId}`);
  } catch (error) {
    if (
      error instanceof AuthorizationError ||
      error instanceof NotFoundError ||
      error instanceof ConflictError
    ) {
      return { error: error.message };
    }
    if (isRedirect(error)) throw error;
    return { error: userFacingError(error, "Unable to save the contract right now. Please try again.") };
  }
}

async function runLifecycleAction(
  contractId: string,
  action: typeof issueContract,
  fallback: string,
): Promise<FormState> {
  try {
    const context = await requirePermission("contracts:write");
    await action(db, {
      organizationId: context.organizationId,
      actorUserId: context.userId,
      contractId,
    });
    revalidateWorkspace([`/contracts/${contractId}`, "/contracts"]);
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

export async function issueContractAction(
  contractId: string,
  prev: FormState,
  formData: FormData,
): Promise<FormState> {
  void prev;
  void formData;
  try {
    const context = await requirePermission("contracts:write");
    await assertEntitlement(db, context.organizationId, "contracts.issue");
    await issueContract(db, {
      organizationId: context.organizationId,
      actorUserId: context.userId,
      contractId,
    });
    revalidateWorkspace([`/contracts/${contractId}`, "/contracts"]);
    return {};
  } catch (error) {
    if (
      error instanceof AuthorizationError ||
      error instanceof EntitlementDeniedError ||
      error instanceof OrganizationRestrictedError ||
      error instanceof NotFoundError ||
      error instanceof ConflictError
    ) {
      return { error: error.message };
    }
    return {
      error: userFacingError(error, "Unable to issue the contract right now. Please try again."),
    };
  }
}

export async function reviseContractAction(
  contractId: string,
  prev: FormState,
  formData: FormData,
): Promise<FormState> {
  void prev;
  void formData;
  return runLifecycleAction(
    contractId,
    reviseContract,
    "Unable to create a new version right now. Please try again.",
  );
}

export async function completeContractAction(
  contractId: string,
  prev: FormState,
  formData: FormData,
): Promise<FormState> {
  void prev;
  void formData;
  return runLifecycleAction(
    contractId,
    completeContract,
    "Unable to complete the contract right now. Please try again.",
  );
}

export async function cancelContractAction(
  contractId: string,
  prev: FormState,
  formData: FormData,
): Promise<FormState> {
  void prev;
  void formData;
  return runLifecycleAction(
    contractId,
    cancelContract,
    "Unable to cancel the contract right now. Please try again.",
  );
}

export async function saveBuilderAsTemplateAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  try {
    await requirePermission("templates:write");
    const context = await requirePermission("contracts:write");
    const parsed = saveTemplateFromBuilderSchema.safeParse({
      name: clean(formData.get("templateName")) ?? clean(formData.get("title")),
      description: clean(formData.get("description")),
    });
    if (!parsed.success) return fieldErrorsFrom(parsed.error);
    const snapshot = parseBuilderSnapshotFromForm(formData);
    if (!snapshot) {
      return { error: "Add at least one clause before saving a template." };
    }
    const template = await createPublishedTemplateFromBuilder(db, {
      organizationId: context.organizationId,
      actorUserId: context.userId,
      name: parsed.data.name,
      description: parsed.data.description,
      snapshot,
    });
    revalidateWorkspace(["/templates", "/contracts/new"]);
    redirect(`/templates/${template.templateId}`);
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

export async function saveContractAsTemplateAction(
  contractId: string,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  try {
    await requirePermission("templates:write");
    const context = await requirePermission("contracts:write");
    const parsed = saveTemplateFromBuilderSchema.safeParse({
      name: clean(formData.get("templateName")),
      description: clean(formData.get("description")),
    });
    if (!parsed.success) return fieldErrorsFrom(parsed.error);

    const contract = await getContractDetailForOrg(db, {
      organizationId: context.organizationId,
      contractId,
    });
    if (!contract) {
      throw new NotFoundError("Contract not found.");
    }
    const current = contract.versions.find((version) => version.version === contract.currentVersion);
    const snapshot = parseBuilderSnapshotJson(current?.builderJson);
    if (!snapshot) {
      return { error: "This contract does not have a reusable clause snapshot." };
    }
    const template = await createPublishedTemplateFromBuilder(db, {
      organizationId: context.organizationId,
      actorUserId: context.userId,
      name: parsed.data.name,
      description: parsed.data.description,
      snapshot,
    });
    revalidateWorkspace(["/templates", `/contracts/${contractId}`]);
    redirect(`/templates/${template.templateId}`);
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
