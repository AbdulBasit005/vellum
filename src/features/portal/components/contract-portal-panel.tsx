import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { SendPortalInviteForm } from "@/features/portal/components/send-invite-form";
import { RevokeInvitationButton } from "@/features/portal/components/revoke-invitation-button";
import { formatDate } from "@/lib/format";

type Invitation = {
  id: string;
  signerName: string;
  signerEmail: string;
  status: string;
  issuedVersion: number;
  sourceDocumentSha256: string | null;
  expiresAt: Date;
  lastViewedAt: Date | null;
  createdAt: Date;
};

export function ContractPortalPanel({
  contractId,
  canSend,
  defaultName,
  defaultEmail,
  invitations,
  deliversToInbox,
}: {
  contractId: string;
  canSend: boolean;
  defaultName: string;
  defaultEmail: string;
  invitations: Invitation[];
  deliversToInbox: boolean;
}) {
  return (
    <div className="grid gap-6">
      <p className="text-sm text-ink-muted">
        {deliversToInbox
          ? "The client portal opens the issued snapshot only. Sending an invitation emails a private link to the signer. You can change the name and email before you send, and copy the link once it is created."
          : "The client portal opens the issued snapshot only. Sending an invitation creates a private link. Copy it after sending — this environment logs mail to the server instead of delivering it to inboxes."}
      </p>
      {canSend ? (
        <SendPortalInviteForm
          contractId={contractId}
          defaultName={defaultName}
          defaultEmail={defaultEmail}
          deliversToInbox={deliversToInbox}
        />
      ) : (
        <p className="text-sm text-ink-muted">You can view invitations but cannot send or revoke them.</p>
      )}
      {invitations.length === 0 ? (
        <EmptyState
          title="No invitations yet"
          description="Send a private link after the contract is issued. The raw link is shown once."
        />
      ) : (
        <ul className="grid gap-2">
          {invitations.map((item) => (
            <li key={item.id} className="border border-line bg-paper-raised px-3 py-2">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="break-words font-medium">
                    {item.signerName} · {item.signerEmail}
                  </p>
                  <p className="mt-1 text-sm text-ink-muted">
                    Snapshot v{item.issuedVersion} · Expires {formatDate(item.expiresAt)}
                    {item.lastViewedAt ? ` · Viewed ${formatDate(item.lastViewedAt)}` : ""}
                    {item.sourceDocumentSha256
                      ? ` · SHA-256 ${item.sourceDocumentSha256.slice(0, 12)}…`
                      : ""}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone={statusTone(item.status)}>{item.status.toLowerCase()}</Badge>
                  {canSend && (item.status === "SENT" || item.status === "VIEWED") ? (
                    <RevokeInvitationButton contractId={contractId} requestId={item.id} />
                  ) : null}
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function statusTone(status: string): "seal" | "success" | "warning" | "danger" | "neutral" {
  if (status === "SENT" || status === "VIEWED") return "warning";
  if (status === "ACCEPTED" || status === "COMPLETED") return "success";
  if (status === "DECLINED" || status === "REVOKED" || status === "EXPIRED") return "danger";
  return "neutral";
}
