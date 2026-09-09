import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Alert } from "@/components/ui/alert";
import { PermissionDenied } from "@/components/permission-denied";
import { ContractDocumentLinks, contractPdfHref } from "@/features/documents/components/document-links";
import { getContractSnapshotForPdf } from "@/features/documents/service";
import { db } from "@/lib/db";
import { hasPermission } from "@/lib/permissions";
import { requireOrganization } from "@/server/session";

export const metadata: Metadata = { title: "Document" };

export default async function ContractDocumentPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ version?: string }>;
}) {
  const context = await requireOrganization();
  if (!hasPermission(context.role, "contracts:read")) {
    return <PermissionDenied title="You cannot view contract documents" />;
  }

  const { id } = await params;
  const { version: rawVersion } = await searchParams;
  let version: number | undefined;
  if (rawVersion?.trim()) {
    const parsed = Number.parseInt(rawVersion, 10);
    if (!Number.isInteger(parsed) || parsed < 1) notFound();
    version = parsed;
  }

  const loaded = await getContractSnapshotForPdf(db, {
    organizationId: context.organizationId,
    contractId: id,
    version,
  });
  if (!loaded) notFound();

  const snapshot = loaded.snapshot;
  const pdfSrc = contractPdfHref(id, snapshot.version);

  const snapshotNote =
    snapshot.templateVersion != null
      ? `This PDF is generated from the stored snapshot. It does not read the live template (pinned template v${snapshot.templateVersion}).`
      : "This PDF is generated from the stored snapshot. It does not read the live template.";

  return (
    <div className="grid min-w-0 gap-4">
      <p className="text-sm text-ink-muted">
        <Link href={`/contracts/${id}`} className="hover:underline">
          {snapshot.title}
        </Link>
        <span aria-hidden="true"> / </span>
        <span>Document v{snapshot.version}</span>
      </p>
      <Alert tone="info" title={`Rendered from contract version ${snapshot.version}`}>
        {snapshotNote}
      </Alert>
      <ContractDocumentLinks contractId={id} version={snapshot.version} />
      <p className="text-sm text-ink-muted md:hidden">On phones, download the PDF instead of using the in-page preview.</p>
      <div className="hidden min-w-0 overflow-hidden border border-line bg-paper-sunken md:block">
        <iframe
          title={`${snapshot.title} PDF preview`}
          src={pdfSrc}
          className="h-[min(80vh,56rem)] w-full bg-paper-sunken"
        />
      </div>
    </div>
  );
}
