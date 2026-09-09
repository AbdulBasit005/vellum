import type { PrismaClient } from "@prisma/client";
import { getContractForOrg } from "@/features/contracts/service";
import { snapshotFromVersion, type ContractVersionSnapshot } from "@/features/documents/snapshot";
import { forOrganization } from "@/server/tenant";

type OrgScope = { organizationId: string };

export async function getContractSnapshotForPdf(
  db: PrismaClient,
  input: OrgScope & { contractId: string; version?: number },
): Promise<{ contractId: string; currentVersion: number; snapshot: ContractVersionSnapshot } | null> {
  const contract = await getContractForOrg(db, {
    organizationId: input.organizationId,
    contractId: input.contractId,
  });
  if (!contract) return null;

  const versionNumber = input.version ?? contract.currentVersion;
  const row = await db.contractVersion.findFirst({
    where: {
      contractId: contract.id,
      version: versionNumber,
      ...forOrganization(input.organizationId),
    },
  });
  if (!row) return null;

  return {
    contractId: contract.id,
    currentVersion: contract.currentVersion,
    snapshot: snapshotFromVersion(row),
  };
}
