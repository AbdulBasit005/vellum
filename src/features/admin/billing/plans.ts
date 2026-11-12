import {
  BUSINESS_ENTITLEMENTS,
  FREE_ENTITLEMENTS,
  PRO_ENTITLEMENTS,
  type Entitlements,
} from "@/server/billing/entitlements";

export type PlanSeed = {
  key: string;
  name: string;
  intervalOptions: string[];
  amountMinor: number;
  currency: string;
  sortOrder: number;
  entitlements: Entitlements;
};

export const DEFAULT_PLAN_SEEDS: PlanSeed[] = [
  {
    key: "free",
    name: "Free",
    intervalOptions: ["MONTHLY"],
    amountMinor: 0,
    currency: "USD",
    sortOrder: 0,
    entitlements: FREE_ENTITLEMENTS,
  },
  {
    key: "pro",
    name: "Pro",
    intervalOptions: ["MONTHLY", "QUARTERLY", "YEARLY"],
    amountMinor: 2900,
    currency: "USD",
    sortOrder: 10,
    entitlements: PRO_ENTITLEMENTS,
  },
  {
    key: "business",
    name: "Business",
    intervalOptions: ["MONTHLY", "QUARTERLY", "YEARLY"],
    amountMinor: 7900,
    currency: "USD",
    sortOrder: 20,
    entitlements: BUSINESS_ENTITLEMENTS,
  },
];
