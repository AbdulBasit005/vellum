import Link from "next/link";
import { Alert } from "@/components/ui/alert";
import { EmptyState } from "@/components/ui/empty-state";
import { UseLibraryTemplateButton } from "@/features/templates/components/use-library-template-button";
import {
  LIBRARY_CATEGORIES,
  LIBRARY_DISCLAIMER,
  listPopularLibraryTemplates,
  type CatalogTemplate,
} from "@/features/templates/library";

export function LibraryDisclaimerBanner() {
  return (
    <Alert tone="info" title="Not legal advice">
      {LIBRARY_DISCLAIMER}
    </Alert>
  );
}

export function LibraryBrowser({
  templates,
  q,
  category,
  canWrite,
}: {
  templates: CatalogTemplate[];
  q: string;
  category: string;
  canWrite: boolean;
}) {
  const popular = listPopularLibraryTemplates();
  const showPopular = !q && !category;

  return (
    <div className="grid gap-5">
      <LibraryDisclaimerBanner />

      <form method="get" className="grid gap-3">
        <input type="hidden" name="tab" value="library" />
        <div className="flex flex-wrap items-end gap-2">
          <div className="grid min-w-0 flex-1 basis-56 gap-1.5">
            <label htmlFor="library-q" className="text-sm font-medium">
              Search
            </label>
            <input
              id="library-q"
              name="q"
              defaultValue={q}
              placeholder="Marketing, NDA, retainer…"
              maxLength={120}
              className="h-10 w-full min-w-0 rounded-[var(--radius-md)] border border-line bg-paper-raised px-3 text-base md:text-sm focus:border-seal"
            />
          </div>
          <button
            type="submit"
            className="h-10 rounded-[var(--radius-md)] bg-seal px-3 text-sm font-medium text-paper-raised hover:bg-seal-hover"
          >
            Search library
          </button>
        </div>
        <fieldset className="flex flex-wrap gap-1">
          <legend className="sr-only">Category</legend>
          <CategoryChip href="/templates?tab=library" active={!category} label="All" />
          {LIBRARY_CATEGORIES.map((item) => {
            const params = new URLSearchParams({ tab: "library", category: item });
            if (q) params.set("q", q);
            return (
              <CategoryChip
                key={item}
                href={`/templates?${params.toString()}`}
                active={category === item}
                label={item}
              />
            );
          })}
        </fieldset>
      </form>

      {showPopular ? (
        <section className="grid gap-2">
          <h2 className="font-serif text-lg">Popular</h2>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {popular.map((item) => (
              <LibraryCard key={item.key} template={item} canWrite={canWrite} />
            ))}
          </div>
        </section>
      ) : null}

      <section className="grid gap-2">
        <h2 className="font-serif text-lg">{category || "All templates"}</h2>
        {templates.length === 0 ? (
          <EmptyState title="No matching templates" description="Try a different search or category." />
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {templates.map((item) => (
              <LibraryCard key={item.key} template={item} canWrite={canWrite} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

function CategoryChip({ href, active, label }: { href: string; active: boolean; label: string }) {
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={
        active
          ? "inline-flex h-9 items-center rounded-[var(--radius-md)] bg-seal px-3 text-sm font-medium text-paper-raised"
          : "inline-flex h-9 items-center rounded-[var(--radius-md)] border border-line bg-paper-raised px-3 text-sm text-ink-muted hover:border-line-strong hover:text-ink"
      }
    >
      {label}
    </Link>
  );
}

function LibraryCard({ template, canWrite }: { template: CatalogTemplate; canWrite: boolean }) {
  return (
    <article className="flex min-w-0 flex-col gap-3 border border-line bg-paper-raised p-4">
      <div className="min-w-0">
        <p className="text-xs font-medium tracking-wide text-ink-muted uppercase">{template.category}</p>
        <h3 className="mt-1 font-serif text-lg text-ink">{template.name}</h3>
        <p className="mt-1 text-sm text-ink-muted">{template.description}</p>
      </div>
      <div className="mt-auto">
        {canWrite ? (
          <UseLibraryTemplateButton sourceKey={template.key} />
        ) : (
          <p className="text-sm text-ink-muted">You can browse the library. An editor can install a copy for this organization.</p>
        )}
      </div>
    </article>
  );
}
