"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { fieldErrorsFrom, type FormState } from "@/lib/form-state";
import { userFacingError } from "@/lib/errors";
import { AuthorizationError } from "@/server/session";
import { NotFoundError } from "@/server/errors";
import { requirePermission } from "@/server/session";
import {
  clientContactSchema,
  clientInputSchema,
  clientNoteSchema,
} from "@/features/clients/schema";
import {
  addClientContact,
  addClientDocument,
  addClientNote,
  createClient,
  updateClient,
} from "@/features/clients/service";
import { assertSafeUpload, storePrivateFile } from "@/features/clients/files";

function clean(value: FormDataEntryValue | null) {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  return trimmed || undefined;
}

function formObject(formData: FormData) {
  return {
    name: clean(formData.get("name")),
    company: clean(formData.get("company")),
    email: clean(formData.get("email")),
    phone: clean(formData.get("phone")),
    addressLine1: clean(formData.get("addressLine1")),
    addressLine2: clean(formData.get("addressLine2")),
    city: clean(formData.get("city")),
    region: clean(formData.get("region")),
    postalCode: clean(formData.get("postalCode")),
    country: clean(formData.get("country")),
    notes: clean(formData.get("notes")),
    status: clean(formData.get("status")),
  };
}

export async function createClientAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  try {
    const context = await requirePermission("clients:write");
    const parsed = clientInputSchema.safeParse(formObject(formData));
    if (!parsed.success) return fieldErrorsFrom(parsed.error);

    const client = await createClient(db, {
      organizationId: context.organizationId,
      actorUserId: context.userId,
      data: parsed.data,
    });
    redirect(`/clients/${client.id}`);
  } catch (error) {
    if (error instanceof AuthorizationError || error instanceof NotFoundError) {
      return { error: error.message };
    }
    if (isRedirect(error)) throw error;
    return { error: userFacingError(error, "Unable to create the client right now. Please try again.") };
  }
}

export async function updateClientAction(
  clientId: string,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  try {
    const context = await requirePermission("clients:write");
    const parsed = clientInputSchema.safeParse(formObject(formData));
    if (!parsed.success) return fieldErrorsFrom(parsed.error);

    await updateClient(db, {
      organizationId: context.organizationId,
      actorUserId: context.userId,
      clientId,
      data: parsed.data,
    });
    revalidatePath(`/clients/${clientId}`);
    redirect(`/clients/${clientId}`);
  } catch (error) {
    if (error instanceof AuthorizationError || error instanceof NotFoundError) {
      return { error: error.message };
    }
    if (isRedirect(error)) throw error;
    return { error: userFacingError(error, "Unable to save the client right now. Please try again.") };
  }
}

export async function addContactAction(
  clientId: string,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  try {
    const context = await requirePermission("clients:write");
    const parsed = clientContactSchema.safeParse({
      name: clean(formData.get("name")),
      email: clean(formData.get("email")),
      phone: clean(formData.get("phone")),
      title: clean(formData.get("title")),
      isPrimary: formData.get("isPrimary") === "on",
    });
    if (!parsed.success) return fieldErrorsFrom(parsed.error);

    await addClientContact(db, {
      organizationId: context.organizationId,
      actorUserId: context.userId,
      clientId,
      data: parsed.data,
    });
    revalidatePath(`/clients/${clientId}`);
    return {};
  } catch (error) {
    if (error instanceof AuthorizationError || error instanceof NotFoundError) {
      return { error: error.message };
    }
    return { error: userFacingError(error, "Unable to add the contact right now. Please try again.") };
  }
}

export async function addNoteAction(
  clientId: string,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  try {
    const context = await requirePermission("clients:write");
    const parsed = clientNoteSchema.safeParse({ body: formData.get("body") });
    if (!parsed.success) return fieldErrorsFrom(parsed.error);

    await addClientNote(db, {
      organizationId: context.organizationId,
      actorUserId: context.userId,
      clientId,
      body: parsed.data.body,
    });
    revalidatePath(`/clients/${clientId}`);
    return {};
  } catch (error) {
    if (error instanceof AuthorizationError || error instanceof NotFoundError) {
      return { error: error.message };
    }
    return { error: userFacingError(error, "Unable to add the note right now. Please try again.") };
  }
}

export async function uploadClientDocumentAction(
  clientId: string,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  try {
    const context = await requirePermission("clients:write");
    const file = formData.get("file");
    if (!(file instanceof File)) {
      return { error: "Choose a file to upload." };
    }
    const uploadError = assertSafeUpload(file);
    if (uploadError) return { error: uploadError };

    const stored = await storePrivateFile(context.organizationId, file);
    await addClientDocument(db, {
      organizationId: context.organizationId,
      actorUserId: context.userId,
      clientId,
      fileName: file.name,
      contentType: file.type,
      byteSize: file.size,
      storageKey: stored.storageKey,
    });
    revalidatePath(`/clients/${clientId}`);
    return {};
  } catch (error) {
    if (error instanceof AuthorizationError || error instanceof NotFoundError) {
      return { error: error.message };
    }
    return { error: userFacingError(error, "Unable to upload the document right now. Please try again.") };
  }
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
