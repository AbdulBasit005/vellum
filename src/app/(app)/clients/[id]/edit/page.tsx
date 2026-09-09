import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PermissionDenied } from "@/components/permission-denied";
import { EditClientForm } from "@/features/clients/components/client-form";
import { getClientForOrg } from "@/features/clients/service";
import { db } from "@/lib/db";
import { hasPermission } from "@/lib/permissions";
import { requireOrganization } from "@/server/session";

export const metadata: Metadata = { title: "Edit client" };

export default async function EditClientPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const context = await requireOrganization();
  if (!hasPermission(context.role, "clients:write")) {
    return <PermissionDenied title="You cannot edit clients" />;
  }

  const { id } = await params;
  const client = await getClientForOrg(db, {
    organizationId: context.organizationId,
    clientId: id,
  });
  if (!client) {
    notFound();
  }

  return (
    <div className="grid gap-4">
      <p className="text-sm text-ink-muted">Editing {client.name}</p>
      <EditClientForm clientId={client.id} values={client} />
    </div>
  );
}
