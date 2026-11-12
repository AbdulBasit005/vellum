"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { brandingSchema, organizationSettingsSchema } from "@/features/organization/schema";
import {
  clearOrganizationLogo,
  clearOrganizationTexture,
  saveOrganizationLogo,
  saveOrganizationTexture,
  updateOrganizationBranding,
  updateOrganizationSettings,
} from "@/features/organization/service";
import { requirePermission } from "@/server/session";
import { ConflictError, NotFoundError } from "@/server/errors";
import {
  assertEntitlement,
  EntitlementDeniedError,
  OrganizationRestrictedError,
} from "@/server/billing/access";

export type OrgFormState = {
  error?: string;
  message?: string;
  fieldErrors?: Record<string, string>;
};

function fieldErrorsFrom(error: { issues: { path: PropertyKey[]; message: string }[] }): OrgFormState {
  const fieldErrors: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path[0];
    if (typeof key === "string" && !fieldErrors[key]) fieldErrors[key] = issue.message;
  }
  return { fieldErrors };
}

export async function updateOrganizationSettingsAction(
  _prev: OrgFormState,
  formData: FormData,
): Promise<OrgFormState> {
  const context = await requirePermission("org:manage");
  const parsed = organizationSettingsSchema.safeParse({
    name: formData.get("name"),
    website: formData.get("website") || undefined,
    contactEmail: formData.get("contactEmail") || undefined,
    phone: formData.get("phone") || undefined,
    addressLine1: formData.get("addressLine1") || undefined,
    addressLine2: formData.get("addressLine2") || undefined,
    city: formData.get("city") || undefined,
    region: formData.get("region") || undefined,
    postalCode: formData.get("postalCode") || undefined,
    country: formData.get("country") || undefined,
    defaultCurrency: formData.get("defaultCurrency"),
    timezone: formData.get("timezone"),
    defaultPaymentTerms: formData.get("defaultPaymentTerms") || undefined,
  });
  if (!parsed.success) return fieldErrorsFrom(parsed.error);

  try {
    await updateOrganizationSettings(db, {
      organizationId: context.organizationId,
      actorUserId: context.userId,
      data: parsed.data,
    });
  } catch (error) {
    if (error instanceof NotFoundError || error instanceof ConflictError) {
      return { error: error.message };
    }
    return { error: "Unable to save organization settings right now. Please try again." };
  }

  revalidatePath("/settings");
  revalidatePath("/settings/organization");
  return { message: "Organization settings saved." };
}

export async function updateBrandingAction(
  _prev: OrgFormState,
  formData: FormData,
): Promise<OrgFormState> {
  const context = await requirePermission("org:manage");
  try {
    await assertEntitlement(db, context.organizationId, "branding.custom");
  } catch (error) {
    if (error instanceof EntitlementDeniedError || error instanceof OrganizationRestrictedError) {
      return { error: error.message };
    }
    throw error;
  }
  const parsed = brandingSchema.safeParse({
    brandColor: formData.get("brandColor") || undefined,
  });
  if (!parsed.success) return fieldErrorsFrom(parsed.error);

  try {
    await updateOrganizationBranding(db, {
      organizationId: context.organizationId,
      actorUserId: context.userId,
      data: parsed.data,
    });

    const logo = formData.get("logo");
    if (logo instanceof File && logo.size > 0) {
      await saveOrganizationLogo(db, {
        organizationId: context.organizationId,
        actorUserId: context.userId,
        file: {
          bytes: Buffer.from(await logo.arrayBuffer()),
          contentType: logo.type || "application/octet-stream",
          fileName: logo.name,
        },
      });
    } else if (formData.get("removeLogo") === "1") {
      await clearOrganizationLogo(db, {
        organizationId: context.organizationId,
        actorUserId: context.userId,
      });
    }

    const texture = formData.get("texture");
    if (texture instanceof File && texture.size > 0) {
      await saveOrganizationTexture(db, {
        organizationId: context.organizationId,
        actorUserId: context.userId,
        file: {
          bytes: Buffer.from(await texture.arrayBuffer()),
          contentType: texture.type || "application/octet-stream",
          fileName: texture.name,
        },
      });
    } else if (formData.get("removeTexture") === "1") {
      await clearOrganizationTexture(db, {
        organizationId: context.organizationId,
        actorUserId: context.userId,
      });
    }
  } catch (error) {
    if (error instanceof Error && /(Logo|Texture) must/.test(error.message)) {
      return { error: error.message };
    }
    return { error: "Unable to save branding right now. Please try again." };
  }

  revalidatePath("/settings");
  revalidatePath("/settings/branding");
  return { message: "Branding saved." };
}

function bankAccountFromForm(formData: FormData) {
  return {
    label: formData.get("label"),
    bankName: formData.get("bankName") || undefined,
    bankAccountName: formData.get("bankAccountName") || undefined,
    bankAccountNumber: formData.get("bankAccountNumber") || undefined,
    bankIban: formData.get("bankIban") || undefined,
    bankSwiftOrBic: formData.get("bankSwiftOrBic") || undefined,
    isDefault: formData.get("isDefault") === "1",
  };
}

export async function createBankAccountAction(
  _prev: OrgFormState,
  formData: FormData,
): Promise<OrgFormState> {
  const context = await requirePermission("org:manage");
  const { bankAccountInputSchema, createBankAccountForOrg } = await import(
    "@/features/organization/bank-accounts"
  );
  const parsed = bankAccountInputSchema.safeParse(bankAccountFromForm(formData));
  if (!parsed.success) return fieldErrorsFrom(parsed.error);
  try {
    await createBankAccountForOrg(db, {
      organizationId: context.organizationId,
      actorUserId: context.userId,
      data: parsed.data,
    });
  } catch (error) {
    if (error instanceof NotFoundError || error instanceof ConflictError) {
      return { error: error.message };
    }
    return { error: "Unable to add the bank account right now. Please try again." };
  }
  revalidatePath("/settings/organization");
  revalidatePath("/invoices/new");
  return { message: "Bank account added." };
}

export async function updateBankAccountAction(
  bankAccountId: string,
  _prev: OrgFormState,
  formData: FormData,
): Promise<OrgFormState> {
  const context = await requirePermission("org:manage");
  const { bankAccountInputSchema, updateBankAccountForOrg } = await import(
    "@/features/organization/bank-accounts"
  );
  const parsed = bankAccountInputSchema.safeParse(bankAccountFromForm(formData));
  if (!parsed.success) return fieldErrorsFrom(parsed.error);
  try {
    await updateBankAccountForOrg(db, {
      organizationId: context.organizationId,
      actorUserId: context.userId,
      bankAccountId,
      data: parsed.data,
    });
  } catch (error) {
    if (error instanceof NotFoundError || error instanceof ConflictError) {
      return { error: error.message };
    }
    return { error: "Unable to save the bank account right now. Please try again." };
  }
  revalidatePath("/settings/organization");
  revalidatePath("/invoices/new");
  return { message: "Bank account saved." };
}

export async function deleteBankAccountAction(
  bankAccountId: string,
  _prev: OrgFormState,
  _formData: FormData,
): Promise<OrgFormState> {
  const context = await requirePermission("org:manage");
  const { deleteBankAccountForOrg } = await import("@/features/organization/bank-accounts");
  try {
    await deleteBankAccountForOrg(db, {
      organizationId: context.organizationId,
      actorUserId: context.userId,
      bankAccountId,
    });
  } catch (error) {
    if (error instanceof NotFoundError || error instanceof ConflictError) {
      return { error: error.message };
    }
    return { error: "Unable to remove the bank account right now. Please try again." };
  }
  revalidatePath("/settings/organization");
  revalidatePath("/invoices/new");
  return { message: "Bank account removed." };
}
