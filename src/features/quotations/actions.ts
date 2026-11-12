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
import { quotationInputSchema } from "@/features/quotations/schema";
import {
  acceptQuotation,
  createQuotation,
  declineQuotation,
  issueQuotation,
  updateDraftQuotation,
  voidQuotation,
} from "@/features/quotations/service";

function clean(value: FormDataEntryValue | null) {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  return trimmed || undefined;
}

function formObject(formData: FormData) {
  const packageTitles = formData.getAll("packageTitle");
  const packageQuantities = formData.getAll("packageQuantity");
  const packageUnitLabels = formData.getAll("packageUnitLabel");
  const packageUnitPrices = formData.getAll("packageUnitPrice");
  const packageNotes = formData.getAll("packageNote");
  const packageObjectives = formData.getAll("packageObjective");
  const packages = packageTitles.map((title, index) => ({
    title: typeof title === "string" ? title : "",
    quantity: typeof packageQuantities[index] === "string" ? packageQuantities[index] : "",
    unitLabel: typeof packageUnitLabels[index] === "string" ? packageUnitLabels[index] : "",
    unitPrice: typeof packageUnitPrices[index] === "string" ? packageUnitPrices[index] : "",
    note: typeof packageNotes[index] === "string" ? packageNotes[index] : "",
    objective: typeof packageObjectives[index] === "string" ? packageObjectives[index] : "",
  }));

  const serviceNames = formData.getAll("serviceName");
  const serviceDescriptions = formData.getAll("serviceDescription");
  const services = serviceNames
    .map((name, index) => ({
      name: typeof name === "string" ? name : "",
      description: typeof serviceDescriptions[index] === "string" ? serviceDescriptions[index] : "",
    }))
    .filter((service) => service.name.trim());

  const termsRaw = clean(formData.get("terms"));
  const terms = termsRaw
    ? termsRaw
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter(Boolean)
    : [];

  return {
    clientId: clean(formData.get("clientId")),
    title: clean(formData.get("title")),
    subject: clean(formData.get("subject")),
    introBody: clean(formData.get("introBody")),
    closingBody: clean(formData.get("closingBody")),
    recipientTitle: clean(formData.get("recipientTitle")),
    signatoryName: clean(formData.get("signatoryName")),
    signatoryTitle: clean(formData.get("signatoryTitle")),
    currency: clean(formData.get("currency")),
    validUntil: clean(formData.get("validUntil")),
    serviceCharge: clean(formData.get("serviceCharge")),
    servicesTitle: clean(formData.get("servicesTitle")),
    servicesIntro: clean(formData.get("servicesIntro")),
    packages,
    services,
    terms,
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

export async function createQuotationAction(_prev: FormState, formData: FormData): Promise<FormState> {
  try {
    const context = await requirePermission("quotations:write");
    const parsed = quotationInputSchema.safeParse(formObject(formData));
    if (!parsed.success) return fieldErrorsFrom(parsed.error);
    const quotation = await createQuotation(db, {
      organizationId: context.organizationId,
      organizationName: context.organizationName,
      actorUserId: context.userId,
      data: parsed.data,
    });
    revalidateWorkspace(["/quotations"]);
    redirect(`/quotations/${quotation.id}`);
  } catch (error) {
    if (isRedirect(error)) throw error;
    if (error instanceof AuthorizationError) return { error: error.message };
    if (error instanceof ConflictError || error instanceof NotFoundError) return { error: error.message };
    return { error: userFacingError(error, "Unable to create the quotation right now. Please try again.") };
  }
}

export async function updateDraftQuotationAction(
  quotationId: string,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  try {
    const context = await requirePermission("quotations:write");
    const parsed = quotationInputSchema.safeParse(formObject(formData));
    if (!parsed.success) return fieldErrorsFrom(parsed.error);
    await updateDraftQuotation(db, {
      organizationId: context.organizationId,
      actorUserId: context.userId,
      quotationId,
      data: parsed.data,
    });
    revalidateWorkspace(["/quotations", `/quotations/${quotationId}`]);
    redirect(`/quotations/${quotationId}`);
  } catch (error) {
    if (isRedirect(error)) throw error;
    if (error instanceof AuthorizationError) return { error: error.message };
    if (error instanceof ConflictError || error instanceof NotFoundError) return { error: error.message };
    return { error: userFacingError(error, "Unable to save the quotation right now. Please try again.") };
  }
}

export async function issueQuotationAction(
  quotationId: string,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  void formData;
  try {
    const context = await requirePermission("quotations:write");
    await assertEntitlement(db, context.organizationId, "quotations.issue");
    await issueQuotation(db, {
      organizationId: context.organizationId,
      organizationName: context.organizationName,
      actorUserId: context.userId,
      quotationId,
    });
    revalidateWorkspace(["/quotations", `/quotations/${quotationId}`]);
    redirect(`/quotations/${quotationId}`);
  } catch (error) {
    if (isRedirect(error)) throw error;
    if (error instanceof EntitlementDeniedError || error instanceof OrganizationRestrictedError) {
      return { error: error.message };
    }
    if (error instanceof AuthorizationError) return { error: error.message };
    if (error instanceof ConflictError || error instanceof NotFoundError) return { error: error.message };
    return { error: userFacingError(error, "Unable to issue the quotation right now. Please try again.") };
  }
}

export async function acceptQuotationAction(
  quotationId: string,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  void formData;
  try {
    const context = await requirePermission("quotations:write");
    await acceptQuotation(db, {
      organizationId: context.organizationId,
      actorUserId: context.userId,
      quotationId,
    });
    revalidateWorkspace(["/quotations", `/quotations/${quotationId}`]);
    redirect(`/quotations/${quotationId}`);
  } catch (error) {
    if (isRedirect(error)) throw error;
    if (error instanceof AuthorizationError) return { error: error.message };
    if (error instanceof ConflictError || error instanceof NotFoundError) return { error: error.message };
    return { error: userFacingError(error, "Unable to accept the quotation right now. Please try again.") };
  }
}

export async function declineQuotationAction(
  quotationId: string,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  void formData;
  try {
    const context = await requirePermission("quotations:write");
    await declineQuotation(db, {
      organizationId: context.organizationId,
      actorUserId: context.userId,
      quotationId,
    });
    revalidateWorkspace(["/quotations", `/quotations/${quotationId}`]);
    redirect(`/quotations/${quotationId}`);
  } catch (error) {
    if (isRedirect(error)) throw error;
    if (error instanceof AuthorizationError) return { error: error.message };
    if (error instanceof ConflictError || error instanceof NotFoundError) return { error: error.message };
    return { error: userFacingError(error, "Unable to decline the quotation right now. Please try again.") };
  }
}

export async function voidQuotationAction(
  quotationId: string,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  void formData;
  try {
    const context = await requirePermission("quotations:write");
    await voidQuotation(db, {
      organizationId: context.organizationId,
      actorUserId: context.userId,
      quotationId,
    });
    revalidateWorkspace(["/quotations", `/quotations/${quotationId}`]);
    redirect(`/quotations/${quotationId}`);
  } catch (error) {
    if (isRedirect(error)) throw error;
    if (error instanceof AuthorizationError) return { error: error.message };
    if (error instanceof ConflictError || error instanceof NotFoundError) return { error: error.message };
    return { error: userFacingError(error, "Unable to void the quotation right now. Please try again.") };
  }
}
