"use client";

import { useActionState, useTransition } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { revokeSigningRequestAction } from "@/features/portal/org-actions";
import type { FormState } from "@/lib/form-state";

const initial: FormState = {};

export function RevokeInvitationButton({
  contractId,
  requestId,
}: {
  contractId: string;
  requestId: string;
}) {
  const confirm = useConfirm();
  const bound = revokeSigningRequestAction.bind(null, contractId, requestId);
  const [state, action, pending] = useActionState(bound, initial);
  const [busy, startTransition] = useTransition();

  return (
    <form
      className="contents"
      onSubmit={(event) => {
        event.preventDefault();
        const formData = new FormData(event.currentTarget);
        startTransition(async () => {
          const ok = await confirm({
            title: "Revoke this invitation?",
            description: "The client link will stop working.",
            confirmLabel: "Revoke invitation",
            tone: "danger",
          });
          if (!ok) return;
          await action(formData);
        });
      }}
    >
      {state.error ? <Alert tone="danger" title={state.error} /> : null}
      <Button type="submit" variant="secondary" size="sm" pending={pending || busy}>
        {pending || busy ? "Revoking…" : "Revoke invitation"}
      </Button>
    </form>
  );
}
