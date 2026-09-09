import type { MetadataRoute } from "next";
import { LIBRARY_KEYS } from "@/features/templates/library";
import { marketingPaths } from "@/features/marketing/paths";

function origin() {
  return (
    process.env.APP_ORIGIN?.replace(/\/$/, "") ||
    process.env.AUTH_URL?.replace(/\/$/, "") ||
    "http://localhost:3000"
  );
}

export default function sitemap(): MetadataRoute.Sitemap {
  const base = origin();
  const staticPaths = [
    marketingPaths.home,
    marketingPaths.features,
    marketingPaths.templates,
    marketingPaths.howItWorks,
    marketingPaths.pricing,
    marketingPaths.security,
    marketingPaths.about,
    marketingPaths.contact,
    marketingPaths.resources,
    marketingPaths.privacy,
    marketingPaths.terms,
  ];
  return [
    ...staticPaths.map((path) => ({
      url: `${base}${path === "/" ? "" : path}`,
      changeFrequency: "weekly" as const,
    })),
    ...LIBRARY_KEYS.map((slug) => ({
      url: `${base}${marketingPaths.template(slug)}`,
      changeFrequency: "monthly" as const,
    })),
  ];
}
