import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import {
  LIBRARY_DISCLAIMER,
  LIBRARY_KEYS,
  getLibraryTemplate,
  isLibraryKey,
} from "@/features/templates/library";
import { catalogClauseTitles, catalogHeadings, catalogPurpose } from "@/features/marketing/catalog-view";
import { marketingMetadata } from "@/features/marketing/metadata";
import { getStartedHref, marketingPaths, hrefForUseTemplate } from "@/features/marketing/paths";
import { primaryCtaClass, secondaryCtaClass } from "@/features/marketing/cta";
import { ContractDocumentFrame } from "@/features/marketing/product-frames";
import { getMarketingWorkspaceHref } from "@/features/marketing/session";

export const dynamicParams = false;

export function generateStaticParams() {
  return LIBRARY_KEYS.map((slug) => ({ slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  if (!isLibraryKey(slug)) return {};
  const template = getLibraryTemplate(slug);
  return marketingMetadata(
    `${template.name} | Contract Templates | Vellum`,
    template.description,
    marketingPaths.template(slug),
  );
}

export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (!isLibraryKey(slug)) notFound();
  const template = getLibraryTemplate(slug);
  const workspaceHref = await getMarketingWorkspaceHref();
  const headings = catalogHeadings(template);
  const clauses = catalogClauseTitles(template, 12);

  return (
    <article className="mx-auto max-w-6xl px-4 py-12 md:py-16">
      <p className="text-sm text-ink-muted">
        <Link href={marketingPaths.templates} className="hover:underline">
          Templates
        </Link>
        <span aria-hidden="true"> / </span>
        {template.name}
      </p>
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <Badge tone="seal">{template.category}</Badge>
      </div>
      <h1 className="mt-3 max-w-3xl font-serif text-4xl tracking-tight text-pretty md:text-5xl">{template.name}</h1>
      <p className="mt-4 max-w-[58ch] text-ink-muted">{template.description}</p>
      <div className="mt-6 flex flex-wrap gap-2">
        <Link href={hrefForUseTemplate(workspaceHref, template.name)} className={primaryCtaClass}>
          Use this template
        </Link>
        {workspaceHref ? (
          <Link href={workspaceHref} className={secondaryCtaClass}>
            Open workspace
          </Link>
        ) : (
          <Link href={getStartedHref(workspaceHref)} className={secondaryCtaClass}>
            Create your free workspace
          </Link>
        )}
      </div>

      <div className="mt-12 grid gap-10 lg:grid-cols-2">
        <section>
          <h2 className="font-serif text-2xl">Best for</h2>
          <p className="mt-2 text-ink-muted">{template.description}</p>
          <h2 className="mt-8 font-serif text-2xl">What the agreement covers</h2>
          <p className="mt-2 text-ink-muted">{catalogPurpose(template)}</p>
          <h2 className="mt-8 font-serif text-2xl">Key sections</h2>
          <ul className="mt-3 grid gap-1 text-sm text-ink-muted">
            {headings.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
          <h2 className="mt-8 font-serif text-2xl">Included clauses</h2>
          <ul className="mt-3 grid gap-1 text-sm text-ink-muted sm:grid-cols-2">
            {clauses.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
          <p className="mt-8 max-w-[54ch] text-sm text-ink-muted">{LIBRARY_DISCLAIMER}</p>
        </section>
        <div className="min-w-0">
          <p className="mb-2 text-sm text-ink-muted">Sample document preview with example parties</p>
          <ContractDocumentFrame templateKey={template.key} />
        </div>
      </div>
    </article>
  );
}
