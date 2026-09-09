import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import { PermissionDenied } from "@/components/permission-denied";
import {
  ArchiveTemplateButton,
  PublishTemplateButton,
  ReviseTemplateButton,
} from "@/features/templates/components/template-actions";
import {
  Activity,
  Body,
  Clauses,
  Overview,
  Variables,
  Versions,
} from "@/features/templates/components/template-sections";
import { getTemplateDetailForOrg, listTemplateActivity } from "@/features/templates/service";
import { templateStatusLabel, templateStatusTone } from "@/features/templates/status";
import { db } from "@/lib/db";
import { hasPermission } from "@/lib/permissions";
import { requireOrganization } from "@/server/session";
import { cn } from "@/lib/cn";

export const metadata: Metadata = { title: "Template" };

const tabs = [
  { id: "overview", label: "Overview" },
  { id: "body", label: "Body" },
  { id: "variables", label: "Variables" },
  { id: "clauses", label: "Clauses" },
  { id: "versions", label: "Versions" },
  { id: "activity", label: "Activity" },
] as const;

type Tab = (typeof tabs)[number]["id"];

export default async function TemplateDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ tab?: string }>;
}) {
  const context = await requireOrganization();
  if (!hasPermission(context.role, "templates:read")) {
    return <PermissionDenied />;
  }

  const { id } = await params;
  const { tab: rawTab } = await searchParams;
  const tab = tabs.some((item) => item.id === rawTab) ? (rawTab as Tab) : "overview";
  const canWrite = hasPermission(context.role, "templates:write");
  const canCreateContract = hasPermission(context.role, "contracts:write");

  const template = await getTemplateDetailForOrg(db, {
    organizationId: context.organizationId,
    templateId: id,
  });
  if (!template) {
    notFound();
  }

  const current = template.versions.find((version) => version.version === template.currentVersion);
  const currentVars = template.variables.filter((item) => item.templateVersionId === current?.id);
  const currentClauses = template.clauses.filter((item) => item.templateVersionId === current?.id);
  const hasPublishedSnapshot = template.versions.some((version) => version.isImmutable);
  const draftEditable = canWrite && template.status === "DRAFT";
  const activity =
    tab === "activity"
      ? await listTemplateActivity(db, {
          organizationId: context.organizationId,
          templateId: id,
        })
      : [];

  return (
    <div className="grid gap-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm text-ink-muted">
            <Link href="/templates" className="hover:underline">
              Templates
            </Link>
            <span aria-hidden="true"> / </span>
            <span className="break-words">{template.name}</span>
          </p>
          <h2 className="mt-1 break-words font-serif text-2xl text-pretty">{template.name}</h2>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <Badge tone={templateStatusTone(template.status)}>
              {templateStatusLabel(template.status)}
            </Badge>
            <span className="text-sm text-ink-muted">v{template.currentVersion}</span>
            {template.category ? <span className="text-sm text-ink-muted">{template.category}</span> : null}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {canCreateContract && hasPublishedSnapshot && template.status !== "ARCHIVED" ? (
            <Link
              href={`/contracts/new?templateId=${template.id}`}
              className="inline-flex h-10 shrink-0 items-center rounded-[var(--radius-md)] bg-seal px-3 text-sm font-medium text-paper-raised hover:bg-seal-hover"
            >
              Create contract
            </Link>
          ) : null}
          {canWrite && template.status === "DRAFT" ? (
            <>
              <Link
                href={`/templates/${template.id}/edit`}
                className="inline-flex h-10 shrink-0 items-center rounded-[var(--radius-md)] border border-line bg-paper-raised px-3 text-sm font-medium hover:border-line-strong"
              >
                Edit draft
              </Link>
              <PublishTemplateButton templateId={template.id} />
              <ArchiveTemplateButton templateId={template.id} />
            </>
          ) : null}
          {canWrite && template.status === "PUBLISHED" ? (
            <>
              <ReviseTemplateButton templateId={template.id} />
              <ArchiveTemplateButton templateId={template.id} />
            </>
          ) : null}
        </div>
      </div>

      {template.status === "DRAFT" && hasPublishedSnapshot ? (
        <p className="text-sm text-ink-muted">
          New contracts still use the last published snapshot. This draft is not used until you publish it.
        </p>
      ) : null}

      <nav className="flex flex-wrap gap-1 border-b border-line" aria-label="Template sections">
        {tabs.map((item) => (
          <Link
            key={item.id}
            href={`/templates/${template.id}?tab=${item.id}`}
            aria-current={tab === item.id ? "page" : undefined}
            className={cn(
              "-mb-px border-b-2 px-3 py-2 text-sm",
              tab === item.id ? "border-seal text-seal" : "border-transparent text-ink-muted hover:text-ink",
            )}
          >
            {item.label}
          </Link>
        ))}
      </nav>

      {tab === "overview" ? <Overview template={template} /> : null}
      {tab === "body" ? <Body body={current?.body ?? template.body} /> : null}
      {tab === "variables" ? (
        <Variables templateId={template.id} canEdit={draftEditable} variables={currentVars} />
      ) : null}
      {tab === "clauses" ? (
        <Clauses templateId={template.id} canEdit={draftEditable} clauses={currentClauses} />
      ) : null}
      {tab === "versions" ? (
        <Versions versions={template.versions} currentVersion={template.currentVersion} />
      ) : null}
      {tab === "activity" ? <Activity items={activity ?? []} /> : null}
    </div>
  );
}
