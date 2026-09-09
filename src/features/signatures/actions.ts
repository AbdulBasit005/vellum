"use server";

import { headers } from "next/headers";
import { revalidateWorkspace } from "@/lib/revalidate-workspace";
import { db } from "@/lib/db";
import { fieldErrorsFrom, type FormState } from "@/lib/form-state";
import { userFacingError } from "@/lib/errors";
import { requestMetadata } from "@/lib/request-meta";
import { ConflictError } from "@/server/errors";
import { PORTAL_INVALID } from "@/features/portal/service";
import { signInputSchema } from "@/features/signatures/schema";
import { completeSignature } from "@/features/signatures/service";
import { consumePortalIpAttempt } from "@/server/rate-limit";

export async function completeSignatureAction(
  token: string,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const parsed = signInputSchema.safeParse({
    typedName: formData.get("typedName"),
    consent: formData.get("consent"),
  });
  if (!parsed.success) return fieldErrorsFrom(parsed.error);

  const headerList = await headers();
  const throttled = await consumePortalIpAttempt(headerList);
  if (!throttled.ok) {
    return { error: throttled.message };
  }

  try {
    await completeSignature(db, token, parsed.data, requestMetadata(headerList));
    revalidateWorkspace([`/review/${token}`, `/review/${token}/sign`]);
    return {};
  } catch (error) {
    if (error instanceof ConflictError) {
      return { error: error.message };
    }
    return { error: userFacingError(error, PORTAL_INVALID) };
  }
}
