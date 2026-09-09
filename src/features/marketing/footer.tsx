import Link from "next/link";
import { marketingPaths } from "@/features/marketing/paths";
import { footerLinkClass } from "@/features/marketing/cta";

export function MarketingFooter({ workspaceHref }: { workspaceHref: string | null }) {
  return (
    <footer className="border-t border-line bg-paper-raised">
      <div className="mx-auto grid max-w-6xl gap-10 px-4 py-12 sm:grid-cols-2 lg:grid-cols-5">
        <div className="min-w-0 sm:col-span-2 lg:col-span-1">
          <p className="font-serif text-lg tracking-tight">Vellum</p>
          <p className="mt-2 max-w-[36ch] text-sm text-ink-muted">
            Contract-to-cash for service businesses. Create an agreement, get it signed, send the invoice, and record
            what was paid.
          </p>
        </div>
        <FooterCol
          title="Product"
          links={[
            { href: marketingPaths.features, label: "Features" },
            { href: marketingPaths.templates, label: "Templates" },
            { href: marketingPaths.howItWorks, label: "How it works" },
            { href: marketingPaths.pricing, label: "Pricing" },
          ]}
        />
        <FooterCol
          title="Company"
          links={[
            { href: marketingPaths.about, label: "About" },
            { href: marketingPaths.contact, label: "Contact" },
            workspaceHref
              ? { href: workspaceHref, label: "Open workspace" }
              : { href: marketingPaths.signIn, label: "Sign in" },
          ]}
        />
        <FooterCol
          title="Resources"
          links={[
            { href: marketingPaths.security, label: "Security" },
            { href: marketingPaths.templates, label: "Template library" },
            { href: marketingPaths.resources, label: "Resources" },
          ]}
        />
        <FooterCol
          title="Legal"
          links={[
            { href: marketingPaths.privacy, label: "Privacy" },
            { href: marketingPaths.terms, label: "Terms" },
          ]}
        />
      </div>
      <div className="border-t border-line">
        <div className="mx-auto flex max-w-6xl flex-col gap-2 px-4 py-4 text-xs text-ink-faint md:flex-row md:items-center md:justify-between">
          <p>© 2026 Vellum</p>
          <p>Templates are business drafting starting points and are not legal advice.</p>
        </div>
      </div>
    </footer>
  );
}

function FooterCol({
  title,
  links,
}: {
  title: string;
  links: Array<{ href: string; label: string }>;
}) {
  return (
    <nav aria-label={title} className="grid content-start gap-2 text-sm">
      <p className="font-medium">{title}</p>
      {links.map((link) => (
        <Link key={`${link.href}-${link.label}`} href={link.href} className={footerLinkClass}>
          {link.label}
        </Link>
      ))}
    </nav>
  );
}
