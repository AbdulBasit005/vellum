export type AdminCapability = "admin:access" | "admin:users" | "admin:billing" | "admin:audit";

export type AdminModule = {
  key: string;
  label: string;
  route: string;
  nav: boolean;
  requiredCapability: AdminCapability;
};

/**
 * Register admin modules here. Adding a module = folder + one line.
 */
export const adminModules: AdminModule[] = [
  {
    key: "overview",
    label: "Overview",
    route: "/admin",
    nav: true,
    requiredCapability: "admin:access",
  },
  {
    key: "users",
    label: "Users",
    route: "/admin/users",
    nav: true,
    requiredCapability: "admin:users",
  },
  {
    key: "plans",
    label: "Plans",
    route: "/admin/plans",
    nav: true,
    requiredCapability: "admin:billing",
  },
  {
    key: "promos",
    label: "Promos",
    route: "/admin/promos",
    nav: true,
    requiredCapability: "admin:billing",
  },
  {
    key: "revenue",
    label: "Revenue",
    route: "/admin/revenue",
    nav: true,
    requiredCapability: "admin:billing",
  },
  {
    key: "payments",
    label: "Failed payments",
    route: "/admin/payments",
    nav: true,
    requiredCapability: "admin:billing",
  },
  {
    key: "audit",
    label: "Audit",
    route: "/admin/audit",
    nav: true,
    requiredCapability: "admin:audit",
  },
];

export function adminNavModules() {
  return adminModules.filter((module) => module.nav);
}
