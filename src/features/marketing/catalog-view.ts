import type { CatalogTemplate } from "@/features/templates/library";

export function catalogHeadings(template: CatalogTemplate): string[] {
  return template.body
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line.startsWith("## "))
    .map((line) => line.slice(3).trim())
    .filter(Boolean);
}

export function catalogPurpose(template: CatalogTemplate): string {
  const match = template.body.match(/## Purpose\s*\n+([\s\S]*?)(?=\n## |\s*$)/);
  return match?.[1]?.trim() ?? template.description;
}

export function catalogClauseTitles(template: CatalogTemplate, limit = 10): string[] {
  return template.clauses.slice(0, limit).map((clause) => clause.title);
}
