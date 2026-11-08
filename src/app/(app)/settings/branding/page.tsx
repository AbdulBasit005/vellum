import type { Metadata } from "next";
import Link from "next/link";
import { BrandingForm } from "@/features/organization/components/settings-forms";
import { getOrganizationForOrg, loadOrgBrand } from "@/features/organization/service";
import { brandImageDataUrl } from "@/features/organization/brand";
import { db } from "@/lib/db";
import { requirePermission } from "@/server/session";

export const metadata: Metadata = { title: "Branding" };

export default async function BrandingSettingsPage() {
  const context = await requirePermission("org:manage");
  const [org, brand] = await Promise.all([
    getOrganizationForOrg(db, context.organizationId),
    loadOrgBrand(db, context.organizationId),
  ]);
  if (!org) {
    return <p className="text-sm text-ink-muted">Organization not found.</p>;
  }

  return (
    <div className="grid gap-4">
      <header>
        <p className="text-sm text-ink-muted">
          <Link href="/settings" className="hover:text-ink">
            Settings
          </Link>
          <span aria-hidden="true"> / </span>
          Branding
        </p>
        <h1 className="font-serif text-2xl">Branding</h1>
        <p className="mt-1 max-w-2xl text-sm text-ink-muted">
          Logo, brand color, and background texture apply to future PDF downloads and the client portal.
          Email uses your organization name. Signed PDF bytes already stored are never regenerated.
        </p>
      </header>
      <BrandingForm
        brandColor={org.brandColor}
        hasLogo={Boolean(org.logoStorageKey || org.logoBytes)}
        hasTexture={Boolean(org.backgroundTextureStorageKey || org.textureBytes)}
        logoDataUrl={brandImageDataUrl(brand?.logoBytes, brand?.logoContentType)}
        textureDataUrl={brandImageDataUrl(brand?.textureBytes, brand?.textureContentType)}
      />
    </div>
  );
}
