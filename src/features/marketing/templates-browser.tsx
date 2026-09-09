import Link from "next/link";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { LIBRARY_CATEGORIES, LIBRARY_DISCLAIMER, type CatalogTemplate } from "@/features/templates/library";
import { TemplateCard } from "@/features/marketing/template-card";
import { marketingPaths } from "@/features/marketing/paths";

export function TemplatesBrowser({
  templates,
  featured,
  q,
  category,
  workspaceHref,
}: {
  templates: CatalogTemplate[];
  featured: CatalogTemplate[];
  q: string;
  category: string;
  workspaceHref: string | null;
}) {
  const showFeatured = !q && !category && featured.length > 0;

  return (
    <div className="grid gap-8">
      <p className="max-w-[62ch] text-sm text-ink-muted">{LIBRARY_DISCLAIMER}</p>

      <form method="get" action={marketingPaths.templates} className="grid gap-3">
        <div className="flex flex-wrap items-end gap-2">
          <div className="min-w-0 flex-1 basis-56">
            <Field id="q" label="Search templates">
              <Input
                id="q"
                name="q"
                defaultValue={q}
                placeholder="NDA, consulting, web development"
                maxLength={120}
              />
            </Field>
          </div>
          <Button type="submit">Search</Button>
        </div>
        <fieldset className="flex flex-wrap gap-1">
          <legend className="sr-only">Category</legend>
          <CategoryChip href={chipHref("", q)} active={!category} label="All" />
          {LIBRARY_CATEGORIES.map((item) => (
            <CategoryChip
              key={item}
              href={chipHref(item, q)}
              active={category === item}
              label={item}
            />
          ))}
        </fieldset>
      </form>

      {showFeatured ? (
        <section>
          <h2 className="font-serif text-2xl">Popular</h2>
          <p className="mt-1 text-sm text-ink-muted">Starting points teams reach for first.</p>
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            {featured.map((template) => (
              <TemplateCard key={template.key} template={template} workspaceHref={workspaceHref} />
            ))}
          </div>
        </section>
      ) : null}

      <section>
        <h2 className="font-serif text-2xl">{showFeatured ? "All templates" : "Templates"}</h2>
        {templates.length === 0 ? (
          <div className="mt-4">
            <EmptyState
              title="No matching templates"
              description="Try a different search or category. Only the public catalog is listed here."
              action={
                <Link href={marketingPaths.templates} className="text-sm text-seal hover:underline">
                  Clear filters
                </Link>
              }
            />
          </div>
        ) : (
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            {templates.map((template) => (
              <TemplateCard key={template.key} template={template} workspaceHref={workspaceHref} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

function chipHref(category: string, q: string) {
  const params = new URLSearchParams();
  if (category) params.set("category", category);
  if (q) params.set("q", q);
  const query = params.toString();
  return query ? `${marketingPaths.templates}?${query}` : marketingPaths.templates;
}

function CategoryChip({ href, active, label }: { href: string; active: boolean; label: string }) {
  return (
    <Link
      href={href}
      className={
        active
          ? "inline-flex h-9 items-center rounded-[var(--radius-md)] bg-seal px-3 text-sm text-paper-raised"
          : "inline-flex h-9 items-center rounded-[var(--radius-md)] border border-line px-3 text-sm hover:border-line-strong"
      }
      aria-current={active ? "page" : undefined}
    >
      {label}
    </Link>
  );
}
