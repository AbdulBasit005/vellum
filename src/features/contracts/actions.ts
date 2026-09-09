"use server";

import { revalidateWorkspace } from "@/lib/revalidate-workspace";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { fieldErrorsFrom, type FormState } from "@/lib/form-state";
import { userFacingError } from "@/lib/errors";
import { AuthorizationError } from "@/server/session";
import { ConflictError, NotFoundError } from "@/server/errors";
import { requirePermission } from "@/server/session";
import { contractInputSchema, customClausesInputSchema } from "@/features/contracts/schema";
import {
  cancelContract,
  completeContract,
  createContract,
  issueContract,
  reviseContract,
  updateDraftContract,
} from "@/features/contracts/service";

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
    });
    revalidateWorkspace(["/contracts"]);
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

    await updateDraftContract(db, {
      organizationId: context.organizationId,
      organizationName: context.organizationName,
      actorUserId: context.userId,
      contractId,
      data: parsed.data,
    });
    revalidateWorkspace([`/contracts/${contractId}`]);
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
  return runLifecycleAction(contractId, issueContract, "Unable to issue the contract right now. Please try again.");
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
