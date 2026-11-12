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
import { invoiceInputSchema } from "@/features/invoices/schema";
import { createInvoice, issueInvoice, updateDraftInvoice, voidInvoice } from "@/features/invoices/service";

function clean(value: FormDataEntryValue | null) {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  return trimmed || undefined;
}

function formObject(formData: FormData) {
  const descriptions = formData.getAll("lineDescription");
  const quantities = formData.getAll("lineQuantity");
  const prices = formData.getAll("lineUnitPrice");
  const lines = descriptions.map((description, index) => ({
    description: typeof description === "string" ? description : "",
    quantity: typeof quantities[index] === "string" ? quantities[index] : "",
    unitPrice: typeof prices[index] === "string" ? prices[index] : "",
  }));

  return {
    clientId: clean(formData.get("clientId")),
    contractId: clean(formData.get("contractId")),
    number: clean(formData.get("number")),
    currency: clean(formData.get("currency")),
    dueAt: clean(formData.get("dueAt")),
    notes: clean(formData.get("notes")),
    paymentTerms: clean(formData.get("paymentTerms")),
    bankName: clean(formData.get("bankName")),
    bankAccountName: clean(formData.get("bankAccountName")),
    bankAccountNumber: clean(formData.get("bankAccountNumber")),
    bankIban: clean(formData.get("bankIban")),
    bankSwiftOrBic: clean(formData.get("bankSwiftOrBic")),
    bankAccountIds: formData
      .getAll("bankAccountIds")
      .filter((value): value is string => typeof value === "string" && value.trim().length > 0),
    discount: clean(formData.get("discount")),
    taxPercent: clean(formData.get("taxPercent")),
    taxLabel: clean(formData.get("taxLabel")),
    lines,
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

export async function createInvoiceAction(_prev: FormState, formData: FormData): Promise<FormState> {
  try {
    const context = await requirePermission("invoices:write");
    const parsed = invoiceInputSchema.safeParse(formObject(formData));
    if (!parsed.success) return fieldErrorsFrom(parsed.error);
    const invoice = await createInvoice(db, {
      organizationId: context.organizationId,
      organizationName: context.organizationName,
      actorUserId: context.userId,
      data: parsed.data,
    });
    revalidateWorkspace(["/invoices"]);
    redirect(`/invoices/${invoice.id}`);
  } catch (error) {
    if (isRedirect(error)) throw error;
    if (error instanceof AuthorizationError) return { error: error.message };
    if (error instanceof ConflictError || error instanceof NotFoundError) return { error: error.message };
    return { error: userFacingError(error, "Unable to create the invoice right now. Please try again.") };
  }
}

export async function updateDraftInvoiceAction(
  invoiceId: string,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  try {
    const context = await requirePermission("invoices:write");
    const parsed = invoiceInputSchema.safeParse(formObject(formData));
    if (!parsed.success) return fieldErrorsFrom(parsed.error);
    await updateDraftInvoice(db, {
      organizationId: context.organizationId,
      actorUserId: context.userId,
      invoiceId,
      data: parsed.data,
    });
    revalidateWorkspace(["/invoices", `/invoices/${invoiceId}`]);
    redirect(`/invoices/${invoiceId}`);
  } catch (error) {
    if (isRedirect(error)) throw error;
    if (error instanceof AuthorizationError) return { error: error.message };
    if (error instanceof ConflictError || error instanceof NotFoundError) return { error: error.message };
    return { error: userFacingError(error, "Unable to save the invoice right now. Please try again.") };
  }
}

export async function issueInvoiceAction(invoiceId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  void formData;
  try {
    const context = await requirePermission("invoices:write");
    await assertEntitlement(db, context.organizationId, "invoices.issue");
    await issueInvoice(db, {
      organizationId: context.organizationId,
      organizationName: context.organizationName,
      actorUserId: context.userId,
      invoiceId,
    });
    revalidateWorkspace(["/invoices", `/invoices/${invoiceId}`]);
    redirect(`/invoices/${invoiceId}`);
  } catch (error) {
    if (isRedirect(error)) throw error;
    if (
      error instanceof AuthorizationError ||
      error instanceof EntitlementDeniedError ||
      error instanceof OrganizationRestrictedError
    ) {
      return { error: error.message };
    }
    if (error instanceof ConflictError || error instanceof NotFoundError) return { error: error.message };
    return { error: userFacingError(error, "Unable to issue the invoice right now. Please try again.") };
  }
}

export async function voidInvoiceAction(invoiceId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  void formData;
  try {
    const context = await requirePermission("invoices:write");
    await voidInvoice(db, {
      organizationId: context.organizationId,
      actorUserId: context.userId,
      invoiceId,
    });
    revalidateWorkspace(["/invoices", `/invoices/${invoiceId}`]);
    redirect(`/invoices/${invoiceId}`);
  } catch (error) {
    if (isRedirect(error)) throw error;
    if (error instanceof AuthorizationError) return { error: error.message };
    if (error instanceof ConflictError || error instanceof NotFoundError) return { error: error.message };
    return { error: userFacingError(error, "Unable to void the invoice right now. Please try again.") };
  }
}
