"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { adminSignInSchema } from "@/features/admin/auth/schema";
import { db } from "@/lib/db";
import { fieldErrorsFrom, type FormState } from "@/lib/form-state";
import { authenticatePlatformAdmin } from "@/server/admin/auth";
import { writeAdminAuditLog } from "@/server/admin/audit";
import { adminSessionCookieName } from "@/server/admin/constants";
import { consumeAdminSignInAttempt } from "@/server/admin/rate-limit";
import {
  clearAdminSessionCookie,
  getPlatformAdmin,
  revokeAdminSessionByToken,
  setAdminSessionCookie,
} from "@/server/admin/session";
import { clientIpFromHeaders } from "@/server/rate-limit";

function isRedirect(error: unknown) {
  return (
    typeof error === "object" &&
    error !== null &&
    "digest" in error &&
    typeof error.digest === "string" &&
    error.digest.startsWith("NEXT_REDIRECT")
  );
}

export async function adminSignInAction(_prev: FormState, formData: FormData): Promise<FormState> {
  try {
    const parsed = adminSignInSchema.safeParse({
      email: formData.get("email"),
      password: formData.get("password"),
      totpCode: formData.get("totpCode"),
    });
    if (!parsed.success) return fieldErrorsFrom(parsed.error);

    const headerList = await headers();
    const ip = clientIpFromHeaders(headerList);
    const userAgent = headerList.get("user-agent");

    const limited = await consumeAdminSignInAttempt({
      ip,
      email: parsed.data.email,
    });
    if (!limited.allowed) {
      return {
        error: "Too many sign-in attempts. Try again in a few minutes.",
      };
    }

    const result = await authenticatePlatformAdmin(db, {
      email: parsed.data.email,
      password: parsed.data.password,
      totpCode: parsed.data.totpCode,
      ip,
      userAgent,
    });

    if (!result.ok) {
      if (result.reason === "locked") {
        return { error: "This account is temporarily locked. Try again later." };
      }
      return { error: "Invalid email, password, or authenticator code." };
    }

    await setAdminSessionCookie(result.rawToken);
    redirect("/admin");
  } catch (error) {
    if (isRedirect(error)) throw error;
    return { error: "Unable to sign in right now. Please try again." };
  }
}

export async function adminSignOutAction(): Promise<void> {
  const jar = await cookies();
  const raw = jar.get(adminSessionCookieName())?.value;
  const headerList = await headers();
  const context = await getPlatformAdmin(db);
  await revokeAdminSessionByToken(db, raw);
  await clearAdminSessionCookie();
  if (context) {
    await writeAdminAuditLog({
      actorAdminId: context.adminId,
      action: "admin.session.revoked",
      targetType: "platform_admin_session",
      targetId: context.sessionId,
      ip: clientIpFromHeaders(headerList),
      userAgent: headerList.get("user-agent"),
    });
  }
  redirect("/admin/sign-in");
}
