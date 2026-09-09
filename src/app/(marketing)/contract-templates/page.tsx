import {
  LIBRARY_CATEGORIES,
  listPopularLibraryTemplates,
  searchLibraryTemplates,
} from "@/features/templates/library";
import { marketingMetadata } from "@/features/marketing/metadata";
import { marketingPaths } from "@/features/marketing/paths";
import { PageIntro } from "@/features/marketing/page-intro";
import { getMarketingWorkspaceHref } from "@/features/marketing/session";
import { TemplatesBrowser } from "@/features/marketing/templates-browser";

export const metadata = marketingMetadata(
  "Contract Templates for Service Businesses | Vellum",
  "Start from original Vellum catalog templates for marketing, technology, creative, consulting, and professional services.",
  marketingPaths.templates,
);

type SearchParams = Promise<{ q?: string; category?: string }>;

export default async function Page({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const q = params.q?.trim() ?? "";
  const category = LIBRARY_CATEGORIES.includes(params.category as (typeof LIBRARY_CATEGORIES)[number])
    ? params.category!
    : "";
  const templates = searchLibraryTemplates(q, category || null);
  const featured = listPopularLibraryTemplates();
  const workspaceHref = await getMarketingWorkspaceHref();

  return (
    <>
      <PageIntro
        title="Start with a better contract."
        lede="Browse the public catalog. These are original Vellum templates, not private organization copies."
      />
      <div className="mx-auto max-w-6xl px-4 pb-16">
        <TemplatesBrowser
          templates={templates}
          featured={featured}
          q={q}
          category={category}
          workspaceHref={workspaceHref}
        />
      </div>
    </>
  );
}
