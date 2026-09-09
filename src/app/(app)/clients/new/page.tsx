import type { Metadata } from "next";
import { PermissionDenied } from "@/components/permission-denied";
import { CreateClientForm } from "@/features/clients/components/client-form";
import { hasPermission } from "@/lib/permissions";
import { requireOrganization } from "@/server/session";

export const metadata: Metadata = { title: "Create client" };

export default async function NewClientPage() {
  const context = await requireOrganization();
  if (!hasPermission(context.role, "clients:write")) {
    return <PermissionDenied title="You cannot create clients" />;
  }

  return (
    <div className="grid gap-4">
      <p className="text-sm text-ink-muted">
        This client will belong only to {context.organizationName}.
      </p>
      <CreateClientForm />
    </div>
  );
}
