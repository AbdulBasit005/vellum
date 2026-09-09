"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { db } from "@/lib/db";
import type { FormState } from "@/lib/form-state";
import { userFacingError } from "@/lib/errors";
import { ConflictError } from "@/server/errors";
import { consumePortalIpAttempt } from "@/server/rate-limit";
import { PORTAL_INVALID, acceptPortalInvitation, declinePortalInvitation } from "@/features/portal/service";

export async function acceptPortalAction(token: string, _prev: FormState, formData: FormData): Promise<FormState> {
  void formData;
  const throttled = await consumePortalIpAttempt(await headers());
  if (!throttled.ok) {
    return { error: throttled.message };
  }
  try {
    await acceptPortalInvitation(db, token);
    revalidatePath(`/review/${token}`);
    return {};
  } catch (error) {
    if (error instanceof ConflictError) {
      return { error: error.message };
    }
    return { error: userFacingError(error, PORTAL_INVALID) };
  }
}

export async function declinePortalAction(token: string, _prev: FormState, formData: FormData): Promise<FormState> {
  void formData;
  const throttled = await consumePortalIpAttempt(await headers());
  if (!throttled.ok) {
    return { error: throttled.message };
  }
  try {
    await declinePortalInvitation(db, token);
    revalidatePath(`/review/${token}`);
    return {};
  } catch (error) {
    if (error instanceof ConflictError) {
      return { error: error.message };
    }
    return { error: userFacingError(error, PORTAL_INVALID) };
  }
}
