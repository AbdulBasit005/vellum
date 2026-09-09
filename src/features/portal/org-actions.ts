"use server";

import { revalidateWorkspace } from "@/lib/revalidate-workspace";
import { db } from "@/lib/db";
import { fieldErrorsFrom, type FormState } from "@/lib/form-state";
import { userFacingError } from "@/lib/errors";
import { AuthorizationError } from "@/server/session";
import { ConflictError, NotFoundError } from "@/server/errors";
import { requirePermission } from "@/server/session";
import { inviteInputSchema } from "@/features/portal/schema";
import { createSigningRequest, revokeSigningRequest } from "@/features/portal/service";
import { portalPath } from "@/features/portal/token";
import { appOrigin } from "@/server/app-origin";

export type InviteFormState = FormState & { portalUrl?: string; sentTo?: string };

function clean(value: FormDataEntryValue | null) {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  return trimmed || undefined;
}

export async function createSigningRequestAction(
  contractId: string,
  _prev: InviteFormState,
  formData: FormData,
): Promise<InviteFormState> {
  try {
    const context = await requirePermission("contracts:send");
    const parsed = inviteInputSchema.safeParse({
      signerName: clean(formData.get("signerName")),
      signerEmail: clean(formData.get("signerEmail")),
      expiresInDays: clean(formData.get("expiresInDays")) ?? 14,
    });
    if (!parsed.success) return fieldErrorsFrom(parsed.error);

    const created = await createSigningRequest(db, {
      organizationId: context.organizationId,
      actorUserId: context.userId,
      contractId,
      data: parsed.data,
    });
    revalidateWorkspace([`/contracts/${contractId}`]);
    return { portalUrl: `${appOrigin()}${portalPath(created.token)}`, sentTo: parsed.data.signerEmail };
  } catch (error) {
    if (
      error instanceof AuthorizationError ||
      error instanceof NotFoundError ||
      error instanceof ConflictError
    ) {
      return { error: error.message };
    }
    return { error: userFacingError(error, "Unable to create the invitation right now. Please try again.") };
  }
}

export async function revokeSigningRequestAction(
  contractId: string,
  requestId: string,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  void formData;
  try {
    const context = await requirePermission("contracts:send");
    await revokeSigningRequest(db, {
      organizationId: context.organizationId,
      actorUserId: context.userId,
      contractId,
      requestId,
    });
    revalidateWorkspace([`/contracts/${contractId}`]);
    return {};
  } catch (error) {
    if (
      error instanceof AuthorizationError ||
      error instanceof NotFoundError ||
      error instanceof ConflictError
    ) {
      return { error: error.message };
    }
    return { error: userFacingError(error, "Unable to revoke the invitation right now. Please try again.") };
  }
}
