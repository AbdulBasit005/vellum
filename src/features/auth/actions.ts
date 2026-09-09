"use server";

import { hash } from "bcryptjs";
import { AuthError } from "next-auth";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { signIn, signOut, unstable_update } from "@/lib/auth";
import { db } from "@/lib/db";
import { slugify } from "@/lib/slug";
import { writeAuditLog } from "@/server/audit";
import { checkSignInRateLimit, consumeSignUpAttempt } from "@/server/rate-limit";
import { requireUser } from "@/server/session";

const signInSchema = z.object({
  email: z.string().email("Enter a valid email address."),
  password: z.string().min(8, "Password must be at least 8 characters."),
});

const signUpSchema = signInSchema.extend({
  name: z.string().trim().min(2, "Enter your name.").max(80),
});

const organizationSchema = z.object({
  name: z.string().trim().min(2, "Enter an organization name.").max(80),
});

export type FormState = {
  error?: string;
  fieldErrors?: Record<string, string>;
};

export async function signInAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const parsed = signInSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
  });

  if (!parsed.success) {
    return fieldErrorsFrom(parsed.error);
  }

  const headerList = await headers();
  const throttled = await checkSignInRateLimit({
    email: parsed.data.email,
    headers: headerList,
  });
  if (!throttled.ok) {
    return { error: throttled.message };
  }

  try {
    await signIn("credentials", {
      email: parsed.data.email.toLowerCase(),
      password: parsed.data.password,
      redirectTo: "/dashboard",
    });
  } catch (error) {
    if (error instanceof AuthError) {
      return {
        error: "Email or password is incorrect. Check your details and try again.",
      };
    }
    throw error;
  }

  return {};
}

export async function signUpAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const parsed = signUpSchema.safeParse({
    name: formData.get("name"),
    email: formData.get("email"),
    password: formData.get("password"),
  });

  if (!parsed.success) {
    return fieldErrorsFrom(parsed.error);
  }

  const email = parsed.data.email.toLowerCase();
  const throttled = await consumeSignUpAttempt({
    email,
    headers: await headers(),
  });
  if (!throttled.ok) {
    return { error: throttled.message };
  }

  const existing = await db.user.findUnique({ where: { email } });
  if (existing) {
    return { error: "An account with that email already exists. Sign in instead." };
  }

  await db.user.create({
    data: {
      name: parsed.data.name,
      email,
      passwordHash: await hash(parsed.data.password, 12),
    },
  });

  try {
    await signIn("credentials", {
      email,
      password: parsed.data.password,
      redirectTo: "/onboarding",
    });
  } catch (error) {
    if (error instanceof AuthError) {
      return { error: "Account created, but sign-in failed. Try signing in." };
    }
    throw error;
  }

  return {};
}

export async function createOrganizationAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const session = await requireUser();
  const parsed = organizationSchema.safeParse({ name: formData.get("name") });
  if (!parsed.success) {
    return fieldErrorsFrom(parsed.error);
  }

  const liveUser = await db.user.findUnique({
    where: { id: session.user.id },
    select: { id: true },
  });
  if (!liveUser) {
    await signOut({ redirectTo: "/sign-in" });
    return {};
  }

  const base = slugify(parsed.data.name);
  const slug = await uniqueSlug(base);

  let organizationId: string;

  try {
    const organization = await db.$transaction(async (tx) => {
      const created = await tx.organization.create({
        data: { name: parsed.data.name, slug },
      });
      await tx.membership.create({
        data: {
          userId: session.user.id,
          organizationId: created.id,
          role: "OWNER",
          status: "ACTIVE",
        },
      });
      return created;
    });

    await writeAuditLog({
      organizationId: organization.id,
      actorUserId: session.user.id,
      action: "organization.created",
      entityType: "organization",
      entityId: organization.id,
      metadata: { name: organization.name },
    });

    organizationId = organization.id;
  } catch (error) {
    if (isMembershipUserForeignKeyError(error)) {
      await signOut({ redirectTo: "/sign-in" });
      return {};
    }
    return { error: "Unable to create the organization right now. Please try again." };
  }

  // Best-effort JWT refresh so the session carries the new organizationId.
  // findActiveMembership has a DB fallback so this is not required for correctness.
  try {
    await unstable_update({ organizationId });
  } catch {
    // Ignore — the app will re-resolve the membership from the DB on next request.
  }

  redirect("/dashboard");
}

export async function signOutAction() {
  await signOut({ redirectTo: "/sign-in" });
}

async function uniqueSlug(base: string) {
  let slug = base;
  let n = 1;
  while (await db.organization.findUnique({ where: { slug } })) {
    n += 1;
    slug = `${base}-${n}`;
  }
  return slug;
}

function fieldErrorsFrom(error: z.ZodError): FormState {
  const fieldErrors: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path[0];
    if (typeof key === "string" && !fieldErrors[key]) {
      fieldErrors[key] = issue.message;
    }
  }
  return { fieldErrors };
}

function isMembershipUserForeignKeyError(error: unknown) {
  if (!error || typeof error !== "object" || !("code" in error) || error.code !== "P2003") {
    return false;
  }
  if (!("meta" in error) || typeof error.meta !== "object" || !error.meta) {
    return false;
  }
  const constraint =
    "constraint" in error.meta && typeof error.meta.constraint === "string"
      ? error.meta.constraint
      : "";
  return constraint === "Membership_userId_fkey";
}
