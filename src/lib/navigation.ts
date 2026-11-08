import type { Permission } from "@/lib/permissions";
import { hasPermission, isRole } from "@/lib/permissions";

export type NavItem = {
  href: string;
  label: string;
  keywords: string[];
  permission?: Permission;
};

export const primaryNav: NavItem[] = [
  { href: "/dashboard", label: "Dashboard", keywords: ["home", "overview"] },
  { href: "/clients", label: "Clients", keywords: ["people", "companies"] },
  { href: "/contracts", label: "Contracts", keywords: ["agreements", "documents"] },
  { href: "/templates", label: "Templates", keywords: ["clauses", "forms"] },
  { href: "/invoices", label: "Invoices", keywords: ["billing", "receivables"] },
  {
    href: "/quotations",
    label: "Quotations",
    keywords: ["quotes", "proposals", "estimates"],
    permission: "quotations:read",
  },
  { href: "/payments", label: "Payments", keywords: ["money", "recorded"] },
  {
    href: "/employees",
    label: "Employees",
    keywords: ["staff", "payroll", "salary", "slips"],
    permission: "employees:read",
  },
  // Documents stay deferred — route remains, but out of primary navigation.
  { href: "/activity", label: "Activity", keywords: ["audit", "log", "history", "timeline"], permission: "audit:read" },
];

export const utilityNav: NavItem[] = [
  { href: "/notifications", label: "Notifications", keywords: ["inbox", "email", "alerts"] },
  { href: "/settings", label: "Settings", keywords: ["organization", "members", "team", "branding"] },
];

export const allNavItems = [...primaryNav, ...utilityNav];

export function navItemsForRole(role: string, items: NavItem[] = allNavItems) {
  if (!isRole(role)) return items.filter((item) => !item.permission);
  return items.filter((item) => !item.permission || hasPermission(role, item.permission));
}
