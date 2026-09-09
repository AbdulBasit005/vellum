"use server";

import { redirect } from "next/navigation";
import {
  createEmployee,
  createSalarySlip,
  updateEmployee,
} from "@/features/employees/service";
import { employeeInputSchema, salarySlipInputSchema } from "@/features/employees/schema";
import { db } from "@/lib/db";
import { userFacingError } from "@/lib/errors";
import { fieldErrorsFrom, type FormState } from "@/lib/form-state";
import { revalidateWorkspace } from "@/lib/revalidate-workspace";
import { AuthorizationError, requirePermission } from "@/server/session";
import { NotFoundError } from "@/server/errors";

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
    typeof (error as { digest?: unknown }).digest === "string" &&
    String((error as { digest: string }).digest).startsWith("NEXT_REDIRECT")
  );
}

function employeeFormObject(formData: FormData) {
  return {
    name: clean(formData.get("name")),
    email: clean(formData.get("email")),
    title: clean(formData.get("title")),
    status: clean(formData.get("status")),
    startDate: clean(formData.get("startDate")),
    endDate: clean(formData.get("endDate")),
    baseSalaryCents: clean(formData.get("baseSalaryCents")),
    currency: clean(formData.get("currency")),
    notes: clean(formData.get("notes")),
  };
}

function slipFormObject(formData: FormData) {
  const labels = formData.getAll("lineLabel");
  const kinds = formData.getAll("lineKind");
  const amounts = formData.getAll("lineAmount");
  const lines = labels
    .map((label, index) => ({
      label: typeof label === "string" ? label : "",
      kind: typeof kinds[index] === "string" ? kinds[index] : "earning",
      amountCents: typeof amounts[index] === "string" ? amounts[index] : "",
    }))
    .filter((line) => line.label.trim() || line.amountCents.trim());

  return {
    periodStart: clean(formData.get("periodStart")),
    periodEnd: clean(formData.get("periodEnd")),
    currency: clean(formData.get("currency")),
    basicCents: clean(formData.get("basicCents")),
    allowancesCents: clean(formData.get("allowancesCents")),
    deductionsCents: clean(formData.get("deductionsCents")),
    lines,
    notes: clean(formData.get("notes")),
  };
}

export async function createEmployeeAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  try {
    const context = await requirePermission("employees:write");
    const parsed = employeeInputSchema.safeParse(employeeFormObject(formData));
    if (!parsed.success) return fieldErrorsFrom(parsed.error);

    const employee = await createEmployee(db, {
      organizationId: context.organizationId,
      actorUserId: context.userId,
      data: parsed.data,
    });
    revalidateWorkspace(["/employees"]);
    redirect(`/employees/${employee.id}`);
  } catch (error) {
    if (error instanceof AuthorizationError || error instanceof NotFoundError) {
      return { error: error.message };
    }
    if (isRedirect(error)) throw error;
    return {
      error: userFacingError(error, "Unable to create the employee right now. Please try again."),
    };
  }
}

export async function updateEmployeeAction(
  employeeId: string,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  try {
    const context = await requirePermission("employees:write");
    const parsed = employeeInputSchema.safeParse(employeeFormObject(formData));
    if (!parsed.success) return fieldErrorsFrom(parsed.error);

    await updateEmployee(db, {
      organizationId: context.organizationId,
      actorUserId: context.userId,
      employeeId,
      data: parsed.data,
    });
    revalidateWorkspace([`/employees/${employeeId}`, "/employees"]);
    redirect(`/employees/${employeeId}`);
  } catch (error) {
    if (error instanceof AuthorizationError || error instanceof NotFoundError) {
      return { error: error.message };
    }
    if (isRedirect(error)) throw error;
    return {
      error: userFacingError(error, "Unable to save the employee right now. Please try again."),
    };
  }
}

export async function createSalarySlipAction(
  employeeId: string,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  try {
    const context = await requirePermission("employees:write");
    const parsed = salarySlipInputSchema.safeParse(slipFormObject(formData));
    if (!parsed.success) return fieldErrorsFrom(parsed.error);

    const slip = await createSalarySlip(db, {
      organizationId: context.organizationId,
      actorUserId: context.userId,
      employeeId,
      data: parsed.data,
    });
    revalidateWorkspace([`/employees/${employeeId}`, "/employees", `/employees/slips/${slip.id}`]);
    redirect(`/employees/slips/${slip.id}`);
  } catch (error) {
    if (error instanceof AuthorizationError || error instanceof NotFoundError) {
      return { error: error.message };
    }
    if (isRedirect(error)) throw error;
    return {
      error: userFacingError(error, "Unable to create the salary slip right now. Please try again."),
    };
  }
}
