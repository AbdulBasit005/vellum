import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Alert } from "@/components/ui/alert";
import { PermissionDenied } from "@/components/permission-denied";
import { EditTemplateForm } from "@/features/templates/components/template-form";
import { getTemplateForOrg } from "@/features/templates/service";
import { db } from "@/lib/db";
import { hasPermission } from "@/lib/permissions";
import { requireOrganization } from "@/server/session";

export const metadata: Metadata = { title: "Edit template" };

export default async function EditTemplatePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const context = await requireOrganization();
  if (!hasPermission(context.role, "templates:write")) {
    return <PermissionDenied title="You cannot edit templates" />;
  }

  const { id } = await params;
  const template = await getTemplateForOrg(db, {
    organizationId: context.organizationId,
    templateId: id,
  });
  if (!template) {
    notFound();
  }

  if (template.status !== "DRAFT") {
    return (
      <Alert tone="warning" title="Only draft templates can be edited">
        Create a new version to change a published template. Existing contracts stay on their snapshot.
      </Alert>
    );
  }

  return (
    <div className="grid gap-4">
      <p className="text-sm text-ink-muted">
        Editing draft v{template.currentVersion} of {template.name}
      </p>
      <EditTemplateForm
        templateId={template.id}
        values={{
          name: template.name,
          description: template.description,
          category: template.category,
          jurisdiction: template.jurisdiction,
          body: template.body,
        }}
      />
    </div>
  );
}
