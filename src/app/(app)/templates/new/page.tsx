import type { Metadata } from "next";
import { PermissionDenied } from "@/components/permission-denied";
import { CreateTemplateForm } from "@/features/templates/components/template-form";
import { hasPermission } from "@/lib/permissions";
import { requireOrganization } from "@/server/session";

export const metadata: Metadata = { title: "Create template" };

export default async function NewTemplatePage() {
  const context = await requireOrganization();
  if (!hasPermission(context.role, "templates:write")) {
    return <PermissionDenied title="You cannot create templates" />;
  }

  return (
    <div className="grid gap-4">
      <p className="text-sm text-ink-muted">
        This template will belong only to {context.organizationName}. Publishing it never changes
        contracts that already exist.
      </p>
      <CreateTemplateForm />
    </div>
  );
}
