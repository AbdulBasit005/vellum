import type { MetadataRoute } from "next";

function origin() {
  return (
    process.env.APP_ORIGIN?.replace(/\/$/, "") ||
    process.env.AUTH_URL?.replace(/\/$/, "") ||
    "http://localhost:3000"
  );
}

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: ["/api/", "/admin", "/admin/", "/api/admin", "/api/admin/"],
    },
    sitemap: `${origin()}/sitemap.xml`,
  };
}
