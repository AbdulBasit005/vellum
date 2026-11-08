import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import type { PrismaClient } from "@prisma/client";
import type { BrandingInput, OrganizationSettingsInput } from "@/features/organization/schema";
import { joinStoragePath } from "@/features/clients/files";
import { writeAuditLog } from "@/server/audit";
import { NotFoundError } from "@/server/errors";
import { log } from "@/server/log";
import { normalizeImageContentType } from "@/features/organization/image-type";

export type PublicOrganization = {
  id: string;
  name: string;
  slug: string;
  website: string | null;
  contactEmail: string | null;
  phone: string | null;
  addressLine1: string | null;
  addressLine2: string | null;
  city: string | null;
  region: string | null;
  postalCode: string | null;
  country: string | null;
  defaultCurrency: string;
  timezone: string;
  defaultPaymentTerms: string | null;
  bankName: string | null;
  bankAccountName: string | null;
  bankAccountNumber: string | null;
  bankIban: string | null;
  bankSwiftOrBic: string | null;
  logoStorageKey: string | null;
  backgroundTextureStorageKey: string | null;
  brandColor: string | null;
};

export type OrgBrand = {
  name: string;
  brandColor: string | null;
  contactEmail: string | null;
  phone: string | null;
  website: string | null;
  addressLines: string[];
  logoBytes: Buffer | null;
  logoContentType: string | null;
  textureBytes: Buffer | null;
  textureContentType: string | null;
};

export function toPublicOrganization(row: {
  id: string;
  name: string;
  slug: string;
  website: string | null;
  contactEmail: string | null;
  phone: string | null;
  addressLine1: string | null;
  addressLine2: string | null;
  city: string | null;
  region: string | null;
  postalCode: string | null;
  country: string | null;
  defaultCurrency: string;
  timezone: string;
  defaultPaymentTerms: string | null;
  bankName: string | null;
  bankAccountName: string | null;
  bankAccountNumber: string | null;
  bankIban: string | null;
  bankSwiftOrBic: string | null;
  logoStorageKey: string | null;
  backgroundTextureStorageKey: string | null;
  brandColor: string | null;
}): PublicOrganization {
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    website: row.website,
    contactEmail: row.contactEmail,
    phone: row.phone,
    addressLine1: row.addressLine1,
    addressLine2: row.addressLine2,
    city: row.city,
    region: row.region,
    postalCode: row.postalCode,
    country: row.country,
    defaultCurrency: row.defaultCurrency,
    timezone: row.timezone,
    defaultPaymentTerms: row.defaultPaymentTerms,
    bankName: row.bankName,
    bankAccountName: row.bankAccountName,
    bankAccountNumber: row.bankAccountNumber,
    bankIban: row.bankIban,
    bankSwiftOrBic: row.bankSwiftOrBic,
    logoStorageKey: row.logoStorageKey,
    backgroundTextureStorageKey: row.backgroundTextureStorageKey,
    brandColor: row.brandColor,
  };
}

export async function getOrganizationForOrg(db: PrismaClient, organizationId: string) {
  return db.organization.findUnique({ where: { id: organizationId } });
}

function addressLines(row: {
  addressLine1: string | null;
  addressLine2: string | null;
  city: string | null;
  region: string | null;
  postalCode: string | null;
  country: string | null;
}) {
  const lines: string[] = [];
  if (row.addressLine1) lines.push(row.addressLine1);
  if (row.addressLine2) lines.push(row.addressLine2);
  const cityLine = [row.city, row.region, row.postalCode].filter(Boolean).join(", ");
  if (cityLine) lines.push(cityLine);
  if (row.country) lines.push(row.country);
  return lines;
}

function imageExtension(contentType: string) {
  if (contentType === "image/png") return "png";
  if (contentType === "image/webp") return "webp";
  return "jpg";
}

function prismaBytes(buffer: Buffer): Uint8Array<ArrayBuffer> {
  const copy = new Uint8Array(buffer.byteLength);
  copy.set(buffer);
  return copy;
}

function imageContentTypeFromKey(storageKey: string) {
  if (storageKey.endsWith(".png")) return "image/png";
  if (storageKey.endsWith(".webp")) return "image/webp";
  return "image/jpeg";
}

async function readBrandImage(
  storageKey: string | null,
  stored?: { bytes: Uint8Array | Buffer | null; contentType: string | null },
): Promise<{ bytes: Buffer; contentType: string } | null> {
  if (stored?.bytes && stored.bytes.byteLength > 0) {
    return {
      bytes: Buffer.from(stored.bytes),
      contentType: stored.contentType || imageContentTypeFromKey(storageKey ?? ""),
    };
  }
  if (!storageKey) return null;
  try {
    const bytes = await readFile(joinStoragePath(storageKey));
    return { bytes, contentType: imageContentTypeFromKey(storageKey) };
  } catch {
    return null;
  }
}

export async function loadOrgBrand(db: PrismaClient, organizationId: string): Promise<OrgBrand | null> {
  const org = await getOrganizationForOrg(db, organizationId);
  if (!org) return null;
  const [logo, texture] = await Promise.all([
    readBrandImage(org.logoStorageKey, { bytes: org.logoBytes, contentType: org.logoContentType }),
    readBrandImage(org.backgroundTextureStorageKey, {
      bytes: org.textureBytes,
      contentType: org.textureContentType,
    }),
  ]);
  return {
    name: org.name,
    brandColor: org.brandColor,
    contactEmail: org.contactEmail,
    phone: org.phone,
    website: org.website,
    addressLines: addressLines(org),
    logoBytes: logo?.bytes ?? null,
    logoContentType: logo?.contentType ?? null,
    textureBytes: texture?.bytes ?? null,
    textureContentType: texture?.contentType ?? null,
  };
}

export async function updateOrganizationSettings(
  db: PrismaClient,
  input: { organizationId: string; actorUserId: string; data: OrganizationSettingsInput },
) {
  const existing = await getOrganizationForOrg(db, input.organizationId);
  if (!existing) throw new NotFoundError("Organization not found.");

  const updated = await db.organization.update({
    where: { id: input.organizationId },
    data: {
      name: input.data.name,
      website: input.data.website ?? null,
      contactEmail: input.data.contactEmail ?? null,
      phone: input.data.phone ?? null,
      addressLine1: input.data.addressLine1 ?? null,
      addressLine2: input.data.addressLine2 ?? null,
      city: input.data.city ?? null,
      region: input.data.region ?? null,
      postalCode: input.data.postalCode ?? null,
      country: input.data.country ?? null,
      defaultCurrency: input.data.defaultCurrency,
      timezone: input.data.timezone,
      defaultPaymentTerms: input.data.defaultPaymentTerms ?? null,
    },
  });

  await writeAuditLog(
    {
      organizationId: input.organizationId,
      actorUserId: input.actorUserId,
      action: "organization.updated",
      entityType: "organization",
      entityId: input.organizationId,
      metadata: { name: updated.name },
    },
    db,
  );

  return updated;
}

export async function updateOrganizationBranding(
  db: PrismaClient,
  input: { organizationId: string; actorUserId: string; data: BrandingInput },
) {
  const existing = await getOrganizationForOrg(db, input.organizationId);
  if (!existing) throw new NotFoundError("Organization not found.");

  const updated = await db.organization.update({
    where: { id: input.organizationId },
    data: { brandColor: input.data.brandColor ?? null },
  });

  await writeAuditLog(
    {
      organizationId: input.organizationId,
      actorUserId: input.actorUserId,
      action: "organization.branding_updated",
      entityType: "organization",
      entityId: input.organizationId,
      metadata: { name: updated.name },
    },
    db,
  );

  return updated;
}

const LOGO_MAX_BYTES = 512 * 1024;

export async function saveOrganizationLogo(
  db: PrismaClient,
  input: {
    organizationId: string;
    actorUserId: string;
    file: { bytes: Buffer; contentType: string; fileName?: string };
  },
) {
  const contentType = normalizeImageContentType(input.file.contentType, input.file.fileName);
  if (!contentType) {
    throw new Error("Logo must be a PNG, JPEG, or WebP image.");
  }
  if (input.file.bytes.byteLength > LOGO_MAX_BYTES) {
    throw new Error("Logo must be 512 KB or smaller.");
  }

  const existing = await getOrganizationForOrg(db, input.organizationId);
  if (!existing) throw new NotFoundError("Organization not found.");

  const ext = imageExtension(contentType);
  const storageKey = path.posix.join("branding", input.organizationId, `logo.${ext}`);
  const absDir = joinStoragePath("branding", input.organizationId);
  try {
    await mkdir(absDir, { recursive: true });
    await writeFile(joinStoragePath(storageKey), input.file.bytes);
  } catch (error) {
    log.warn("branding.logo_disk_write_failed", {
      organizationId: input.organizationId,
      message: error instanceof Error ? error.message : "write failed",
    });
  }

  if (existing.logoStorageKey && existing.logoStorageKey !== storageKey) {
    try {
      await unlink(joinStoragePath(existing.logoStorageKey));
    } catch {
      // ignore missing old logo
    }
  }

  const updated = await db.organization.update({
    where: { id: input.organizationId },
    data: {
      logoStorageKey: storageKey,
      logoBytes: prismaBytes(input.file.bytes),
      logoContentType: contentType,
    },
  });

  await writeAuditLog(
    {
      organizationId: input.organizationId,
      actorUserId: input.actorUserId,
      action: "organization.logo_updated",
      entityType: "organization",
      entityId: input.organizationId,
      metadata: { name: updated.name, fileName: `logo.${ext}` },
    },
    db,
  );

  return updated;
}

export async function clearOrganizationLogo(
  db: PrismaClient,
  input: { organizationId: string; actorUserId: string },
) {
  const existing = await getOrganizationForOrg(db, input.organizationId);
  if (!existing) throw new NotFoundError("Organization not found.");
  if (existing.logoStorageKey) {
    try {
      await unlink(joinStoragePath(existing.logoStorageKey));
    } catch {
      // ignore
    }
  }
  const updated = await db.organization.update({
    where: { id: input.organizationId },
    data: { logoStorageKey: null, logoBytes: null, logoContentType: null },
  });
  await writeAuditLog(
    {
      organizationId: input.organizationId,
      actorUserId: input.actorUserId,
      action: "organization.logo_removed",
      entityType: "organization",
      entityId: input.organizationId,
      metadata: { name: updated.name },
    },
    db,
  );
  return updated;
}

const TEXTURE_MAX_BYTES = 1024 * 1024;

export async function saveOrganizationTexture(
  db: PrismaClient,
  input: {
    organizationId: string;
    actorUserId: string;
    file: { bytes: Buffer; contentType: string; fileName?: string };
  },
) {
  const contentType = normalizeImageContentType(input.file.contentType, input.file.fileName);
  if (!contentType) {
    throw new Error("Texture must be a PNG, JPEG, or WebP image.");
  }
  if (input.file.bytes.byteLength > TEXTURE_MAX_BYTES) {
    throw new Error("Texture must be 1 MB or smaller.");
  }

  const existing = await getOrganizationForOrg(db, input.organizationId);
  if (!existing) throw new NotFoundError("Organization not found.");

  const ext = imageExtension(contentType);
  const storageKey = path.posix.join("branding", input.organizationId, `texture.${ext}`);
  const absDir = joinStoragePath("branding", input.organizationId);
  try {
    await mkdir(absDir, { recursive: true });
    await writeFile(joinStoragePath(storageKey), input.file.bytes);
  } catch (error) {
    log.warn("branding.texture_disk_write_failed", {
      organizationId: input.organizationId,
      message: error instanceof Error ? error.message : "write failed",
    });
  }

  if (existing.backgroundTextureStorageKey && existing.backgroundTextureStorageKey !== storageKey) {
    try {
      await unlink(joinStoragePath(existing.backgroundTextureStorageKey));
    } catch {
      // ignore missing old texture
    }
  }

  const updated = await db.organization.update({
    where: { id: input.organizationId },
    data: {
      backgroundTextureStorageKey: storageKey,
      textureBytes: prismaBytes(input.file.bytes),
      textureContentType: contentType,
    },
  });

  await writeAuditLog(
    {
      organizationId: input.organizationId,
      actorUserId: input.actorUserId,
      action: "organization.texture_updated",
      entityType: "organization",
      entityId: input.organizationId,
      metadata: { name: updated.name, fileName: `texture.${ext}` },
    },
    db,
  );

  return updated;
}

export async function clearOrganizationTexture(
  db: PrismaClient,
  input: { organizationId: string; actorUserId: string },
) {
  const existing = await getOrganizationForOrg(db, input.organizationId);
  if (!existing) throw new NotFoundError("Organization not found.");
  if (existing.backgroundTextureStorageKey) {
    try {
      await unlink(joinStoragePath(existing.backgroundTextureStorageKey));
    } catch {
      // ignore
    }
  }
  const updated = await db.organization.update({
    where: { id: input.organizationId },
    data: { backgroundTextureStorageKey: null, textureBytes: null, textureContentType: null },
  });
  await writeAuditLog(
    {
      organizationId: input.organizationId,
      actorUserId: input.actorUserId,
      action: "organization.texture_removed",
      entityType: "organization",
      entityId: input.organizationId,
      metadata: { name: updated.name },
    },
    db,
  );
  return updated;
}
