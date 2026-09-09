export const marketingPaths = {
  home: "/",
  features: "/features",
  /** Public catalog. `/templates` is the signed-in workspace library. */
  templates: "/contract-templates",
  template: (slug: string) => `/contract-templates/${slug}` as const,
  howItWorks: "/how-it-works",
  pricing: "/pricing",
  security: "/security",
  about: "/about",
  contact: "/contact",
  resources: "/resources",
  privacy: "/privacy",
  terms: "/terms",
  signIn: "/sign-in",
  signUp: "/sign-up",
} as const;

export const marketingNav = [
  { href: marketingPaths.features, label: "Product" },
  { href: marketingPaths.templates, label: "Templates" },
  { href: marketingPaths.howItWorks, label: "How it works" },
  { href: marketingPaths.pricing, label: "Pricing" },
  { href: marketingPaths.resources, label: "Resources" },
] as const;

export function hrefForUseTemplate(workspaceHref: string | null, query?: string) {
  if (!workspaceHref) return marketingPaths.signUp;
  const params = new URLSearchParams({ tab: "library" });
  if (query) params.set("q", query);
  return `/templates?${params.toString()}`;
}

export function getStartedHref(workspaceHref: string | null) {
  return workspaceHref ?? marketingPaths.signUp;
}

export function navItemIsActive(href: string, pathname: string) {
  if (href === marketingPaths.home) return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}
