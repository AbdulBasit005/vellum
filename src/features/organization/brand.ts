import type { OrgBrand } from "@/features/organization/service";

export type PdfBrandOptions = {
  brandColor?: string | null;
  logoBytes?: Buffer | null;
  textureBytes?: Buffer | null;
  contactLines?: string[];
};

export function pdfBrandFromOrg(brand: OrgBrand | null | undefined): PdfBrandOptions | undefined {
  if (!brand) return undefined;
  return {
    brandColor: brand.brandColor,
    logoBytes: brand.logoBytes,
    textureBytes: brand.textureBytes,
    contactLines: [
      ...brand.addressLines,
      brand.contactEmail,
      brand.phone,
      brand.website,
    ].filter((line): line is string => Boolean(line)),
  };
}

export function brandImageDataUrl(
  bytes: Buffer | null | undefined,
  contentType: string | null | undefined,
) {
  if (!bytes?.length || !contentType) return null;
  return `data:${contentType};base64,${bytes.toString("base64")}`;
}

export function hexToRgb(hex: string | null | undefined): [number, number, number] | null {
  if (!hex || !/^#[0-9A-Fa-f]{6}$/.test(hex)) return null;
  const value = hex.slice(1);
  return [
    Number.parseInt(value.slice(0, 2), 16) / 255,
    Number.parseInt(value.slice(2, 4), 16) / 255,
    Number.parseInt(value.slice(4, 6), 16) / 255,
  ];
}
