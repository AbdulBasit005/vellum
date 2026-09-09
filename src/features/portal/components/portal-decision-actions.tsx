"use client";

import { useActionState, useTransition } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { PortalPanel } from "@/features/portal/components/portal-panel";
import { acceptPortalAction, declinePortalAction } from "@/features/portal/portal-actions";
import type { FormState } from "@/lib/form-state";

const initial: FormState = {};

export function PortalDecisionActions({ token }: { token: string }) {
  const confirm = useConfirm();
  const accept = acceptPortalAction.bind(null, token);
  const decline = declinePortalAction.bind(null, token);
  const [acceptState, acceptForm, acceptPending] = useActionState(accept, initial);
  const [declineState, declineForm, declinePending] = useActionState(decline, initial);
  const [busy, startTransition] = useTransition();
  const pending = acceptPending || declinePending || busy;
  const error = acceptState.error || declineState.error;

  return (
    <PortalPanel
      title="Your decision"
      description="Accept to continue with signing, or decline to close this invitation."
    >
      <div className="grid gap-3">
        {error ? <Alert tone="danger" title={error} /> : null}
        <div className="flex flex-wrap gap-2">
          <form id="portal-accept-form" action={acceptForm}>
            <Button type="submit" pending={acceptPending} disabled={pending}>
              {acceptPending ? "Accepting…" : "Accept agreement"}
            </Button>
          </form>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              const formData = new FormData(event.currentTarget);
              startTransition(async () => {
                const ok = await confirm({
                  title: "Decline this agreement?",
                  description: "You will not be able to open it again with this invitation.",
                  confirmLabel: "Decline",
                  tone: "danger",
                });
                if (!ok) return;
                await declineForm(formData);
              });
            }}
          >
            <Button type="submit" variant="secondary" pending={declinePending || busy} disabled={pending}>
              {declinePending || busy ? "Declining…" : "Decline"}
            </Button>
          </form>
        </div>
      </div>
    </PortalPanel>
  );
}
