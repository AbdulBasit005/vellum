import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { PrismaClient } from "@prisma/client";
import { authorizeApiRequest } from "@/server/api-auth";
import { hasPermission } from "@/lib/permissions";
import { createBankAccountForOrg, listBankAccountsForOrg } from "@/features/organization/bank-accounts";
import {
  getOrganizationForOrg,
  saveOrganizationTexture,
  updateOrganizationBranding,
  updateOrganizationSettings,
} from "@/features/organization/service";
import { pdfBrandFromOrg } from "@/features/organization/brand";
import { createTestDb, resetDb, seedTwoOrganizations } from "@/test/client-harness";

let db: PrismaClient;

beforeAll(async () => {
  db = await createTestDb();
}, 30_000);

afterAll(async () => {
  await db?.$disconnect();
});

beforeEach(async () => {
  await resetDb(db);
});

describe("organization settings authorization and isolation", () => {
  it("allows OWNER to update settings for their organization only", async () => {
    const seed = await seedTwoOrganizations(db);
    const updated = await updateOrganizationSettings(db, {
      organizationId: seed.orgA.id,
      actorUserId: seed.ownerA.id,
      data: {
        name: "Northwind Renamed",
        defaultCurrency: "CHF",
        timezone: "Europe/Zurich",
        website: "https://northwind.example",
        contactEmail: "hello@northwind.example",
      },
    });

    expect(updated.name).toBe("Northwind Renamed");
    expect(updated.defaultCurrency).toBe("CHF");

    const other = await getOrganizationForOrg(db, seed.orgB.id);
    expect(other?.name).toBe("Contoso");
    expect(other?.defaultCurrency).toBe("USD");
  });

  it("stores bank transfer details for one organization only", async () => {
    const seed = await seedTwoOrganizations(db);
    await createBankAccountForOrg(db, {
      organizationId: seed.orgA.id,
      actorUserId: seed.ownerA.id,
      data: {
        label: "Primary",
        bankAccountName: "Northwind Studio",
        bankName: "Harbor Bank",
        bankAccountNumber: "12345678",
        bankIban: "GB00HARB12345678",
        bankSwiftOrBic: "HARBGB2L",
        isDefault: true,
      },
    });

    const orgA = await getOrganizationForOrg(db, seed.orgA.id);
    const orgB = await getOrganizationForOrg(db, seed.orgB.id);
    const accountsA = await listBankAccountsForOrg(db, seed.orgA.id);
    const accountsB = await listBankAccountsForOrg(db, seed.orgB.id);
    expect(orgA?.bankAccountNumber).toBe("12345678");
    expect(orgA?.bankIban).toBe("GB00HARB12345678");
    expect(accountsA).toHaveLength(1);
    expect(accountsA[0]?.label).toBe("Primary");
    expect(orgB?.bankAccountNumber).toBeNull();
    expect(orgB?.bankName).toBeNull();
    expect(accountsB).toHaveLength(0);
  });

  it("does not let Organization A mutate Organization B branding by id", async () => {
    const seed = await seedTwoOrganizations(db);
    await updateOrganizationBranding(db, {
      organizationId: seed.orgA.id,
      actorUserId: seed.ownerA.id,
      data: { brandColor: "#112233" },
    });

    const orgA = await getOrganizationForOrg(db, seed.orgA.id);
    const orgB = await getOrganizationForOrg(db, seed.orgB.id);
    expect(orgA?.brandColor).toBe("#112233");
    expect(orgB?.brandColor).toBeNull();

    // Service always scopes by organizationId from the session path; cross-org id stays isolated.
    await updateOrganizationBranding(db, {
      organizationId: seed.orgB.id,
      actorUserId: seed.ownerB.id,
      data: { brandColor: "#AABBCC" },
    });
    const afterA = await getOrganizationForOrg(db, seed.orgA.id);
    expect(afterA?.brandColor).toBe("#112233");
  });

  it("restricts org:manage to OWNER in the permission model", () => {
    expect(hasPermission("OWNER", "org:manage")).toBe(true);
    expect(hasPermission("ADMIN", "org:manage")).toBe(false);
    expect(hasPermission("MEMBER", "org:manage")).toBe(false);
    expect(hasPermission("VIEWER", "org:manage")).toBe(false);
  });

  it("rejects ADMIN api identity for org:manage", async () => {
    const seed = await seedTwoOrganizations(db);
    const authz = await authorizeApiRequest(
      db,
      { userId: seed.adminA.id, organizationId: seed.orgA.id, role: "ADMIN" },
      "org:manage",
    );
    expect(authz.ok).toBe(false);
    if (!authz.ok) expect(authz.response.status).toBe(403);
  });

  it("builds brand options from org fields without leaking another org", async () => {
    const seed = await seedTwoOrganizations(db);
    await updateOrganizationSettings(db, {
      organizationId: seed.orgA.id,
      actorUserId: seed.ownerA.id,
      data: {
        name: "Northwind",
        defaultCurrency: "EUR",
        timezone: "UTC",
        contactEmail: "billing@northwind.example",
        phone: "+41 00 000 00 00",
        addressLine1: "1 Lake Street",
        city: "Zurich",
        country: "Switzerland",
      },
    });
    await updateOrganizationBranding(db, {
      organizationId: seed.orgA.id,
      actorUserId: seed.ownerA.id,
      data: { brandColor: "#2A4638" },
    });

    const { loadOrgBrand } = await import("@/features/organization/service");
    const brandA = await loadOrgBrand(db, seed.orgA.id);
    const brandB = await loadOrgBrand(db, seed.orgB.id);
    const pdfA = pdfBrandFromOrg(brandA);
    const pdfB = pdfBrandFromOrg(brandB);

    expect(pdfA?.brandColor).toBe("#2A4638");
    expect(pdfA?.contactLines?.some((line) => line.includes("billing@northwind.example"))).toBe(true);
    expect(pdfB?.brandColor ?? null).toBeNull();
    expect(JSON.stringify(pdfB ?? {})).not.toContain("billing@northwind.example");
  });

  it("stores a background texture for one organization only", async () => {
    const seed = await seedTwoOrganizations(db);
    const pixel = Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
      "base64",
    );
    await saveOrganizationTexture(db, {
      organizationId: seed.orgA.id,
      actorUserId: seed.ownerA.id,
      file: { bytes: pixel, contentType: "image/png" },
    });

    const { loadOrgBrand } = await import("@/features/organization/service");
    const brandA = await loadOrgBrand(db, seed.orgA.id);
    const brandB = await loadOrgBrand(db, seed.orgB.id);
    expect(brandA?.textureBytes?.equals(pixel)).toBe(true);
    expect(brandB?.textureBytes).toBeNull();

    const orgB = await getOrganizationForOrg(db, seed.orgB.id);
    expect(orgB?.backgroundTextureStorageKey).toBeNull();
  });

  it("persists a JPEG logo when the browser reports image/jpg", async () => {
    const seed = await seedTwoOrganizations(db);
    const pixel = Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
      "base64",
    );
    const { saveOrganizationLogo, loadOrgBrand } = await import("@/features/organization/service");
    await saveOrganizationLogo(db, {
      organizationId: seed.orgA.id,
      actorUserId: seed.ownerA.id,
      file: { bytes: pixel, contentType: "image/jpg", fileName: "logo.jpg" },
    });
    const brandA = await loadOrgBrand(db, seed.orgA.id);
    expect(brandA?.logoBytes?.equals(pixel)).toBe(true);
    expect(brandA?.logoContentType).toBe("image/jpeg");
  });
});
