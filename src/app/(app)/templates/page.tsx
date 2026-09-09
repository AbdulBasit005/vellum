import type { Metadata } from "next";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { Table, THead, Th, Td } from "@/components/ui/table";
import { PermissionDenied } from "@/components/permission-denied";
import { LibraryBrowser } from "@/features/templates/components/library-browser";
import { TemplateFilters } from "@/features/templates/components/template-filters";
import { PAGE_SIZE, TEMPLATE_STATUSES } from "@/features/templates/schema";
import { listTemplates } from "@/features/templates/service";
import { LIBRARY_CATEGORIES, searchLibraryTemplates } from "@/features/templates/library";
import { templateStatusLabel, templateStatusTone } from "@/features/templates/status";
import { db } from "@/lib/db";
import { formatDate } from "@/lib/format";
import { hasPermission } from "@/lib/permissions";
import { requireOrganization } from "@/server/session";
import { cn } from "@/lib/cn";

export const metadata: Metadata = { title: "Templates" };

type SearchParams = Promise<{
  q?: string;
  status?: string;
  page?: string;
  tab?: string;
  category?: string;
}>;

export default async function TemplatesPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const context = await requireOrganization();
  if (!hasPermission(context.role, "templates:read")) {
    return <PermissionDenied />;
  }

  const params = await searchParams;
  const tab = params.tab === "yours" ? "yours" : "library";
  const q = params.q?.trim() ?? "";
  const status = TEMPLATE_STATUSES.includes(params.status as (typeof TEMPLATE_STATUSES)[number])
    ? params.status!
    : "all";
  const page = Math.max(1, Number(params.page) || 1);
  const canWrite = hasPermission(context.role, "templates:write");
  const category = LIBRARY_CATEGORIES.includes(params.category as (typeof LIBRARY_CATEGORIES)[number])
    ? params.category!
    : "";

  const libraryItems = searchLibraryTemplates(q, category || null);

  const result =
    tab === "yours"
      ? await listTemplates(db, {
          organizationId: context.organizationId,
          q,
          status: status === "all" ? "all" : (status as (typeof TEMPLATE_STATUSES)[number]),
          page,
        })
      : null;

  return (
    <div className="grid gap-4">
      <nav className="flex flex-wrap gap-1 border-b border-line" aria-label="Template collections">
        <TabLink href="/templates?tab=library" active={tab === "library"} label="Library" />
        <TabLink href="/templates?tab=yours" active={tab === "yours"} label="Your templates" />
      </nav>

      {tab === "library" ? (
        <LibraryBrowser templates={libraryItems} q={q} category={category} canWrite={canWrite} />
      ) : null}

      {tab === "yours" && result ? (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-ink-muted tabular">
              {result.total} {result.total === 1 ? "template" : "templates"}
            </p>
            {canWrite ? (
              <Link
                href="/templates/new"
                className="inline-flex h-10 items-center rounded-[var(--radius-md)] border border-line bg-paper-raised px-3 text-sm font-medium hover:border-line-strong"
              >
                Create blank template
              </Link>
            ) : null}
          </div>

          <TemplateFilters q={q} status={status} />

          {result.total === 0 ? (
            <EmptyState
              title={q || status !== "all" ? "No matching templates" : "No templates in this organization yet"}
              description={
                q || status !== "all"
                  ? "Try a different search or status."
                  : "Install a library template, or write a custom template. Publishing never changes existing contracts."
              }
              action={
                canWrite && !q && status === "all" ? (
                  <div className="flex flex-wrap gap-2">
                    <Link
                      href="/templates?tab=library"
                      className="inline-flex h-10 items-center rounded-[var(--radius-md)] bg-seal px-3 text-sm font-medium text-paper-raised hover:bg-seal-hover"
                    >
                      Browse library
                    </Link>
                    <Link
                      href="/templates/new"
                      className="inline-flex h-10 items-center rounded-[var(--radius-md)] border border-line bg-paper-raised px-3 text-sm font-medium hover:border-line-strong"
                    >
                      Create blank template
                    </Link>
                  </div>
                ) : null
              }
            />
          ) : (
            <>
              <Table>
                <THead>
                  <tr>
                    <Th>Name</Th>
                    <Th>Status</Th>
                    <Th>Version</Th>
                    <Th>Category</Th>
                    <Th>Updated</Th>
                  </tr>
                </THead>
                <tbody>
                  {result.items.map((template) => (
                    <tr key={template.id} className="border-b border-line last:border-b-0">
                      <Td className="max-w-56 min-w-0">
                        <Link
                          href={`/templates/${template.id}`}
                          className="block truncate font-medium text-seal hover:underline"
                        >
                          {template.name}
                        </Link>
                      </Td>
                      <Td>
                        <Badge tone={templateStatusTone(template.status)}>
                          {templateStatusLabel(template.status)}
                        </Badge>
                      </Td>
                      <Td className="tabular text-ink-muted">v{template.currentVersion}</Td>
                      <Td className="max-w-40 min-w-0 truncate text-ink-muted">{template.category || "—"}</Td>
                      <Td className="tabular text-ink-muted">{formatDate(template.updatedAt)}</Td>
                    </tr>
                  ))}
                </tbody>
              </Table>
              <Pagination
                page={result.page}
                pageCount={result.pageCount}
                q={q}
                status={status}
                pageSize={PAGE_SIZE}
                total={result.total}
              />
            </>
          )}
        </>
      ) : null}
    </div>
  );
}

function TabLink({ href, active, label }: { href: string; active: boolean; label: string }) {
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={cn(
        "-mb-px border-b-2 px-3 py-2 text-sm",
        active ? "border-seal text-seal" : "border-transparent text-ink-muted hover:text-ink",
      )}
    >
      {label}
    </Link>
  );
}

function Pagination({
  page,
  pageCount,
  q,
  status,
  total,
  pageSize,
}: {
  page: number;
  pageCount: number;
  q: string;
  status: string;
  total: number;
  pageSize: number;
}) {
  if (pageCount <= 1) return null;
  const href = (next: number) => {
    const params = new URLSearchParams();
    params.set("tab", "yours");
    if (q) params.set("q", q);
    if (status !== "all") params.set("status", status);
    if (next > 1) params.set("page", String(next));
    return `/templates?${params.toString()}`;
  };

  return (
    <nav className="flex items-center justify-between text-sm" aria-label="Pagination">
      <p className="text-ink-muted tabular">
        {Math.min((page - 1) * pageSize + 1, total)}–{Math.min(page * pageSize, total)} of {total}
      </p>
      <div className="flex gap-2">
        {page <= 1 ? (
          <span className="inline-flex h-10 items-center px-2 text-ink-faint">Previous</span>
        ) : (
          <Link href={href(page - 1)} className="inline-flex h-10 items-center px-2 text-seal hover:underline">
            Previous
          </Link>
        )}
        {page >= pageCount ? (
          <span className="inline-flex h-10 items-center px-2 text-ink-faint">Next</span>
        ) : (
          <Link href={href(page + 1)} className="inline-flex h-10 items-center px-2 text-seal hover:underline">
            Next
          </Link>
        )}
      </div>
    </nav>
  );
}
