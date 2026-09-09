import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { catalogHeadings } from "@/features/marketing/catalog-view";
import type { CatalogTemplate } from "@/features/templates/library";
import { marketingPaths, hrefForUseTemplate } from "@/features/marketing/paths";
import { primaryCtaClass, secondaryCtaClass } from "@/features/marketing/cta";

export function TemplateCard({
  template,
  workspaceHref,
}: {
  template: CatalogTemplate;
  workspaceHref: string | null;
}) {
  const sections = catalogHeadings(template).slice(0, 4);
  return (
    <article className="marketing-template-card flex h-full flex-col border border-line bg-paper-raised p-4 hover:border-line-strong">
      <Badge tone="seal">{template.category}</Badge>
      <h3 className="mt-3 font-serif text-xl">
        <Link href={marketingPaths.template(template.key)} className="hover:underline">
          {template.name}
        </Link>
      </h3>
      <p className="mt-2 flex-1 text-sm text-ink-muted">{template.description}</p>
      {sections.length > 0 ? (
        <p className="mt-3 text-xs text-ink-faint">
          {sections.join(", ")}
        </p>
      ) : null}
      <div className="mt-4 flex flex-wrap gap-2">
        <Link href={hrefForUseTemplate(workspaceHref, template.name)} className={primaryCtaClass}>
          Use template
        </Link>
        <Link href={marketingPaths.template(template.key)} className={secondaryCtaClass}>
          View details
        </Link>
      </div>
    </article>
  );
}
