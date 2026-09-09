"use server";

import { revalidateWorkspace } from "@/lib/revalidate-workspace";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { fieldErrorsFrom, type FormState } from "@/lib/form-state";
import { userFacingError } from "@/lib/errors";
import { AuthorizationError } from "@/server/session";
import { ConflictError, NotFoundError } from "@/server/errors";
import { requirePermission } from "@/server/session";
import { paymentInputSchema, paymentReverseSchema } from "@/features/payments/schema";
import { recordPayment, reversePayment } from "@/features/payments/service";

function clean(value: FormDataEntryValue | null) {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  return trimmed || undefined;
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

export async function recordPaymentAction(_prev: FormState, formData: FormData): Promise<FormState> {
  try {
    const context = await requirePermission("payments:record");
    const parsed = paymentInputSchema.safeParse({
      invoiceId: clean(formData.get("invoiceId")),
      amount: clean(formData.get("amount")),
      currency: clean(formData.get("currency")),
      method: clean(formData.get("method")),
      receivedAt: clean(formData.get("receivedAt")),
      reference: clean(formData.get("reference")),
      notes: clean(formData.get("notes")),
    });
    if (!parsed.success) return fieldErrorsFrom(parsed.error);
    const payment = await recordPayment(db, {
      organizationId: context.organizationId,
      organizationName: context.organizationName,
      actorUserId: context.userId,
      actorName: context.userName,
      data: parsed.data,
    });
    revalidateWorkspace(["/payments", "/invoices", `/invoices/${parsed.data.invoiceId}`]);
    redirect(`/payments/${payment.id}`);
  } catch (error) {
    if (isRedirect(error)) throw error;
    if (error instanceof AuthorizationError) return { error: error.message };
    if (error instanceof ConflictError || error instanceof NotFoundError) return { error: error.message };
    return { error: userFacingError(error, "Unable to record the payment right now. Please try again.") };
  }
}

export async function reversePaymentAction(
  paymentId: string,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  try {
    const context = await requirePermission("payments:record");
    const parsed = paymentReverseSchema.safeParse({
      reason: clean(formData.get("reason")),
    });
    if (!parsed.success) return fieldErrorsFrom(parsed.error);
    const payment = await reversePayment(db, {
      organizationId: context.organizationId,
      actorUserId: context.userId,
      paymentId,
      reason: parsed.data.reason,
    });
    const paths = ["/payments", `/payments/${paymentId}`];
    if (payment) paths.push(`/invoices/${payment.invoiceId}`);
    revalidateWorkspace(paths);
    redirect(`/payments/${paymentId}`);
  } catch (error) {
    if (isRedirect(error)) throw error;
    if (error instanceof AuthorizationError) return { error: error.message };
    if (error instanceof ConflictError || error instanceof NotFoundError) return { error: error.message };
    return { error: userFacingError(error, "Unable to reverse the payment right now. Please try again.") };
  }
}
