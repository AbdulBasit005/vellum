import type { Metadata } from "next";

export function marketingMetadata(title: string, description: string, path = "/"): Metadata {
  return {
    title: { absolute: title },
    description,
    alternates: { canonical: path },
    openGraph: {
      title,
      description,
      url: path,
      type: "website",
      siteName: "Vellum",
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
    },
  };
}
