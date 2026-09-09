import type { Metadata } from "next";
import Link from "next/link";
import { headers } from "next/headers";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { PortalDecisionActions } from "@/features/portal/components/portal-decision-actions";
import {
  PortalDetailBlock,
  PortalDetailRow,
  PortalDetails,
} from "@/features/portal/components/portal-details";
import { PortalDocumentSplit } from "@/features/portal/components/portal-document-split";
import { PortalPageHeader } from "@/features/portal/components/portal-page-header";
import { PortalPanel } from "@/features/portal/components/portal-panel";
import { PortalSection } from "@/features/portal/components/portal-section";
import { PortalStatusPanel } from "@/features/portal/components/portal-status-panel";
import { PortalStepper } from "@/features/portal/components/portal-stepper";
import { PortalThrottled } from "@/features/portal/components/portal-throttled";
import { PORTAL_INVALID, resolvePortalAccess } from "@/features/portal/service";
import { toPublicEvidence } from "@/features/signatures/access";
import { getSignedDocumentForRequest } from "@/features/signatures/service";
import { db } from "@/lib/db";
import { formatDate, formatMoney } from "@/lib/format";
import { consumePortalIpAttempt } from "@/server/rate-limit";

export const metadata: Metadata = { title: "Review agreement" };

function InvalidInvitation() {
  return (
    <PortalStatusPanel>
      <Alert tone="warning" title="Invitation unavailable">
        {PORTAL_INVALID}
      </Alert>
    </PortalStatusPanel>
  );
}

export default async function ReviewAgreementPage({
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
  const signed =
    review.invitationStatus === "COMPLETED"
      ? await getSignedDocumentForRequest(db, access.requestId)
      : null;
  const evidence = signed ? toPublicEvidence(signed.evidenceJson) : null;

  return (
    <PortalDocumentSplit pdfTitle={review.title} pdfSrc={pdfHref}>
      <PortalStepper current="review" reviewHref={`/review/${token}`} />

      <PortalPageHeader
        eyebrow={review.organizationName}
        title={review.title}
        badges={
          <>
            <Badge tone="seal">Issued snapshot v{review.issuedVersion}</Badge>
            <Badge tone={review.invitationStatus === "COMPLETED" ? "success" : undefined}>
              {statusLabel(review.invitationStatus)}
            </Badge>
          </>
        }
      />

      <Alert
        tone={review.invitationStatus === "COMPLETED" ? "success" : "info"}
        title={
          review.invitationStatus === "COMPLETED"
            ? "This is the signed record of the issued snapshot"
            : "This is the issued contract snapshot"
        }
      >
        {review.invitationStatus === "COMPLETED"
          ? "The PDF preview is the immutable signed record. Later template or draft edits do not change it."
          : "The PDF preview is generated from the version that was issued. Later template or draft edits do not change it."}
      </Alert>

      <PortalDetails>
        <PortalDetailRow label="Prepared by" value={review.organizationName} />
        <PortalDetailRow
          label="Client"
          value={
            review.clientCompany ? `${review.clientName} · ${review.clientCompany}` : review.clientName
          }
        />
        <PortalDetailRow label="Signer" value={`${review.signerName} (${review.signerEmail})`} />
        <PortalDetailRow
          label="Value"
          value={formatMoney(review.valueCents, review.currency)}
        />
        <PortalDetailRow
          label="Start"
          value={review.startDate ? formatDate(review.startDate) : null}
        />
        <PortalDetailRow label="End" value={review.endDate ? formatDate(review.endDate) : null} />
        <PortalDetailBlock label="Payment terms">
          <span className="whitespace-pre-wrap">{review.paymentTerms || "—"}</span>
        </PortalDetailBlock>
        <PortalDetailBlock label="Description">
          <span className="whitespace-pre-wrap">{review.description || "—"}</span>
        </PortalDetailBlock>
        <PortalDetailRow label="Invitation expires" value={formatDate(review.expiresAt)} />
        {review.sourceDocumentSha256 ? (
          <PortalDetailRow label="Issued document SHA-256" value={review.sourceDocumentSha256} mono />
        ) : null}
        {evidence ? (
          <PortalDetailRow label="Signed document SHA-256" value={evidence.signedDocumentSha256} mono />
        ) : null}
      </PortalDetails>

      <PortalSection title="Signature requirements">
        <ul className="list-disc space-y-1.5 pl-5 text-sm text-ink">
          <li>Review the issued PDF in full.</li>
          <li>Accept the agreement to continue, or decline this invitation.</li>
          <li>Sign only this issued snapshot after explicit consent.</li>
        </ul>
      </PortalSection>

      {review.canAccept || review.canDecline ? <PortalDecisionActions token={token} /> : null}

      {review.canSign ? (
        <PortalPanel
          title="Ready to sign"
          description="You accepted this agreement. Continue when you are ready to record your signature."
        >
          <div className="grid gap-2">
            <Link
              href={`/review/${token}/sign`}
              className="inline-flex h-10 items-center justify-center rounded-[var(--radius-md)] bg-seal px-3 text-sm font-medium text-paper-raised transition-[background-color] duration-[var(--duration)] ease-[var(--ease)] hover:bg-seal-hover"
            >
              Continue to signing
            </Link>
            <p className="text-sm text-ink-muted">
              You will confirm consent and type your name on the issued snapshot. Signing records
              evidence; it is not a claim that the signature is legally binding everywhere.
            </p>
          </div>
        </PortalPanel>
      ) : null}

      {evidence ? (
        <PortalPanel title="Signature evidence">
          <div className="grid gap-2 text-sm">
            <p>
              Signed by {evidence.typedName} at {evidence.signedAt} for roles{" "}
              {evidence.signatureRoles.join(", ")}.
            </p>
            <p className="text-ink-muted">
              This is a technical record of consent, identity, document hash, and timestamp. It does
              not assert legal validity in every jurisdiction.
            </p>
          </div>
        </PortalPanel>
      ) : null}
    </PortalDocumentSplit>
  );
}

function statusLabel(status: string) {
  if (status === "COMPLETED") return "Signed";
  if (status === "ACCEPTED") return "Accepted";
  if (status === "VIEWED") return "Viewed";
  return "Ready for review";
}
