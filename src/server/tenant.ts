export function forOrganization(organizationId: string) {
  return { organizationId };
}

export function ownedByOrganization<T extends { organizationId: string }>(
  record: T | null | undefined,
  organizationId: string,
): T | null {
  if (!record || record.organizationId !== organizationId) {
    return null;
  }
  return record;
}
