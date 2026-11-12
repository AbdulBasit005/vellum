import type { PrismaClient } from "@prisma/client";
import {
  applyRestrictedOverride,
  entitlementAllows,
  FREE_ENTITLEMENTS,
  parseEntitlementsJson,
  type EntitlementKey,
  type Entitlements,
} from "@/server/billing/entitlements";

export type OrgAccessStatus = "FULL" | "RESTRICTED" | "SUSPENDED";
export type UserAccountStatus = "ACTIVE" | "SUSPENDED" | "DELETION_SCHEDULED";

export type AccessSnapshot = {
  organizationId: string;
  accessStatus: OrgAccessStatus;
  planKey: string;
  entitlements: Entitlements;
  subscriptionStatus: string | null;
};

function asAccessStatus(value: string): OrgAccessStatus {
  if (value === "RESTRICTED" || value === "SUSPENDED") return value;
  return "FULL";
}

/**
 * Live entitlement resolution. Orgs without a subscription → free.
 * RESTRICTED/SUSPENDED strip paid writes (decision A: existing portal links still work at portal layer).
 */
export async function getOrganizationAccess(
  client: PrismaClient,
  organizationId: string,
): Promise<AccessSnapshot> {
  const org = await client.organization.findUnique({
    where: { id: organizationId },
    select: {
      id: true,
      accessStatus: true,
      subscription: {
        select: {
          status: true,
          plan: { select: { key: true, entitlementsJson: true } },
        },
      },
    },
  });

  if (!org) {
    return {
      organizationId,
      accessStatus: "FULL",
      planKey: "free",
      entitlements: { ...FREE_ENTITLEMENTS },
      subscriptionStatus: null,
    };
  }

  const accessStatus = asAccessStatus(org.accessStatus);
  let planKey = "free";
  let entitlements: Entitlements = { ...FREE_ENTITLEMENTS };
  let subscriptionStatus: string | null = null;

  if (org.subscription) {
    subscriptionStatus = org.subscription.status;
    planKey = org.subscription.plan.key;
    entitlements = parseEntitlementsJson(org.subscription.plan.entitlementsJson);
  }

  if (accessStatus === "RESTRICTED" || accessStatus === "SUSPENDED") {
    entitlements = applyRestrictedOverride(entitlements);
  }

  return {
    organizationId: org.id,
    accessStatus,
    planKey,
    entitlements,
    subscriptionStatus,
  };
}

export function canUseEntitlement(access: AccessSnapshot, key: EntitlementKey): boolean {
  return entitlementAllows(access.entitlements[key]);
}

export function entitlementLimit(access: AccessSnapshot, key: EntitlementKey): number | null {
  const value = access.entitlements[key];
  if (typeof value !== "number") return null;
  return value;
}

export class EntitlementDeniedError extends Error {
  readonly code = "ENTITLEMENT_DENIED";
  constructor(message = "Your plan does not include this action.") {
    super(message);
    this.name = "EntitlementDeniedError";
  }
}

export class OrganizationRestrictedError extends Error {
  readonly code = "ORG_RESTRICTED";
  constructor(message = "This organization is restricted. Existing data stays readable.") {
    super(message);
    this.name = "OrganizationRestrictedError";
  }
}

export async function assertEntitlement(
  client: PrismaClient,
  organizationId: string,
  key: EntitlementKey,
) {
  const access = await getOrganizationAccess(client, organizationId);
  if (!canUseEntitlement(access, key)) {
    if (access.accessStatus === "RESTRICTED" || access.accessStatus === "SUSPENDED") {
      throw new OrganizationRestrictedError();
    }
    throw new EntitlementDeniedError();
  }
  return access;
}
