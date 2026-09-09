export const LIBRARY_CATALOG_VERSION = 1;

export const LIBRARY_DISCLAIMER =
  "This document is a business drafting starting point. It is not legal advice and is not written for any specific jurisdiction. Have qualified counsel review it before you rely on it.";

export const LIBRARY_DISCLAIMER_FOOTER =
  "Business drafting starting point. Not legal advice. Not written for a specific jurisdiction.";

export const LIBRARY_CATEGORIES = [
  "Marketing",
  "Technology",
  "Creative",
  "Consulting",
  "Professional Services",
] as const;

export type LibraryCategory = (typeof LIBRARY_CATEGORIES)[number];

export const LIBRARY_KEYS = [
  "marketing-services",
  "social-media-management",
  "web-development",
  "software-development",
  "graphic-design",
  "photography",
  "video-production",
  "consulting",
  "freelance-services",
  "it-services",
  "maintenance-support",
  "nda",
  "independent-contractor",
  "retainer",
] as const;

export type LibraryKey = (typeof LIBRARY_KEYS)[number];

export type CatalogVariable = {
  key: string;
  label: string;
  source: "CUSTOM";
  defaultValue: string | null;
  required: boolean;
};

export type CatalogClause = {
  key: string;
  title: string;
  body: string;
  isRequired: boolean;
};

export type CatalogTemplate = {
  key: LibraryKey;
  version: number;
  name: string;
  description: string;
  category: LibraryCategory;
  popular: boolean;
  jurisdiction: string;
  body: string;
  variables: CatalogVariable[];
  clauses: CatalogClause[];
};

export function isLibraryKey(value: string): value is LibraryKey {
  return (LIBRARY_KEYS as readonly string[]).includes(value);
}
