import type { Metadata } from "next";
import Link from "next/link";
import { headers } from "next/headers";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { PORTAL_INVALID, resolvePortalAccess } from "@/features/portal/service";
import { PortalDocumentSplit } from "@/features/portal/components/portal-document-split";
import { PortalPageHeader } from "@/features/portal/components/portal-page-header";
import { PortalPanel } from "@/features/portal/components/portal-panel";
import { PortalSection } from "@/features/portal/components/portal-section";
import { PortalStatusPanel } from "@/features/portal/components/portal-status-panel";
import { PortalStepper } from "@/features/portal/components/portal-stepper";
import { PortalThrottled } from "@/features/portal/components/portal-throttled";
import { SignAgreementForm } from "@/features/signatures/components/sign-form";
import { signatureRolesForClient } from "@/features/signatures/slots";
import { documentModelFromSnapshot } from "@/features/documents/snapshot";
import { db } from "@/lib/db";
import { consumePortalIpAttempt } from "@/server/rate-limit";

export const metadata: Metadata = { title: "Sign agreement" };

function InvalidInvitation() {
  return (
    <PortalStatusPanel>
      <Alert tone="warning" title="Invitation unavailable">
        {PORTAL_INVALID}
      </Alert>
    </PortalStatusPanel>
  );
}

export default async function SignAgreementPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const throttled = await consumePortalIpAttempt(await headers());
  if (!throttled.ok) {
    return <PortalThrottled />;
  }
  if (!/^[A-Za-z0-9_-]{20,128}$/.test(token)) {
    return <InvalidInvitation />;
  }

  const access = await resolvePortalAccess(db, token);
  if (access.kind === "invalid") {
    return <InvalidInvitation />;
  }
  if (access.kind === "declined") {
    return (
      <PortalStatusPanel>
        <Alert tone="info" title="You declined this agreement">
          {`This invitation from ${access.organizationName} is closed.`}
        </Alert>
      </PortalStatusPanel>
    );
  }

  const review = access.review;
  const pdfHref = `/review/${token}/pdf`;
  const model = documentModelFromSnapshot(access.snapshot);
  const roles = signatureRolesForClient(model.signatures, {
    signerName: review.signerName,
    clientName: review.clientName,
  });

  if (review.invitationStatus === "COMPLETED") {
    return (
      <PortalStatusPanel>
        <div className="grid gap-4">
          <Alert tone="success" title="This issued snapshot is already signed">
            The signed record is available on the review page. The original snapshot was not changed.
          </Alert>
          <Link href={`/review/${token}`} className="text-sm font-medium text-seal hover:underline">
            Back to review
          </Link>
        </div>
      </PortalStatusPanel>
    );
  }

  if (!review.canSign) {
    return (
      <PortalStatusPanel>
        <div className="grid gap-4">
          <Alert tone="info" title="Accept the agreement first">
            Signing is only available after you accept this issued snapshot.
          </Alert>
          <Link href={`/review/${token}`} className="text-sm font-medium text-seal hover:underline">
            Back to review
          </Link>
        </div>
      </PortalStatusPanel>
    );
  }

  return (
    <PortalDocumentSplit pdfTitle={review.title} pdfSrc={pdfHref}>
      <PortalStepper current="sign" reviewHref={`/review/${token}`} />

      <PortalPageHeader
        eyebrow={
          <>
            <Link href={`/review/${token}`} className="hover:underline">
              Review
            </Link>
            <span aria-hidden="true"> / </span>
            Sign
          </>
        }
        title={review.title}
        badges={
          <>
            <Badge tone="seal">Issued snapshot v{review.issuedVersion}</Badge>
            <Badge>Signing as {review.signerName}</Badge>
          </>
        }
      />

      <Alert tone="info" title="You are signing this exact issued snapshot">
        A later template or draft change does not change this document.
      </Alert>

      {review.sourceDocumentSha256 ? (
        <p className="break-all rounded-[var(--radius-md)] border border-line bg-paper-sunken px-3 py-2 font-mono text-xs text-ink-muted">
          {`Version ${review.issuedVersion} · SHA-256 ${review.sourceDocumentSha256}`}
        </p>
      ) : null}

      <PortalSection title="Who must sign">
        <p className="text-sm text-ink">
          {roles.length > 0
            ? `This invitation applies to: ${roles.join(", ")}.`
            : "This snapshot has no matching signature placeholder for you."}
        </p>
      </PortalSection>

      {roles.length > 0 ? (
        <PortalPanel
          title="Record your signature"
          description="Type your name and confirm consent to sign this issued snapshot."
        >
          <SignAgreementForm token={token} signerName={review.signerName} />
        </PortalPanel>
      ) : (
        <Alert tone="warning" title="Cannot sign this snapshot">
          There is no signature placeholder that matches this signer.
        </Alert>
      )}
    </PortalDocumentSplit>
  );
}
