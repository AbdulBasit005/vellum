import { PortalFrame } from "@/features/portal/components/portal-frame";
import { brandImageDataUrl } from "@/features/organization/brand";
import { loadOrgBrand } from "@/features/organization/service";
import { resolvePortalAccess } from "@/features/portal/service";
import { db } from "@/lib/db";

export default async function ReviewTokenLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  let organizationName = "Client portal";
  let logoDataUrl: string | null = null;
  let textureDataUrl: string | null = null;
  let brandColor: string | null = null;

  if (/^[A-Za-z0-9_-]{20,128}$/.test(token)) {
    const access = await resolvePortalAccess(db, token);
    if (access.kind === "review" || access.kind === "declined") {
      organizationName =
        access.kind === "review" ? access.snapshot.organizationName : access.organizationName;
      const brand = await loadOrgBrand(db, access.organizationId);
      if (brand) {
        organizationName = brand.name;
        brandColor = brand.brandColor;
        logoDataUrl = brandImageDataUrl(brand.logoBytes, brand.logoContentType);
        textureDataUrl = brandImageDataUrl(brand.textureBytes, brand.textureContentType);
      }
    }
  }

  return (
    <PortalFrame
      organizationName={organizationName}
      logoDataUrl={logoDataUrl}
      textureDataUrl={textureDataUrl}
      brandColor={brandColor}
    >
      {children}
    </PortalFrame>
  );
}
