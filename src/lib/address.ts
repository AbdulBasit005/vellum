export type PostalAddressInput = {
  addressLine1?: string | null;
  addressLine2?: string | null;
  city?: string | null;
  region?: string | null;
  postalCode?: string | null;
  country?: string | null;
};

export function formatPostalAddressLines(input: PostalAddressInput): string[] {
  const lines: string[] = [];
  if (input.addressLine1?.trim()) lines.push(input.addressLine1.trim());
  if (input.addressLine2?.trim()) lines.push(input.addressLine2.trim());
  const cityLine = [input.city, input.region, input.postalCode]
    .map((part) => part?.trim())
    .filter((part): part is string => Boolean(part))
    .join(", ");
  if (cityLine) lines.push(cityLine);
  if (input.country?.trim()) lines.push(input.country.trim());
  return lines;
}

export function formatPostalAddress(input: PostalAddressInput): string {
  return formatPostalAddressLines(input).join("\n");
}
