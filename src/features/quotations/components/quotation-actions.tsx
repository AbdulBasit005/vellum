"use client";

import { useActionState, useTransition } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { useConfirm } from "@/components/ui/confirm-dialog";
import {
  acceptQuotationAction,
  declineQuotationAction,
  issueQuotationAction,
  voidQuotationAction,
} from "@/features/quotations/actions";
import type { FormState } from "@/lib/form-state";

const initial: FormState = {};

export function IssueQuotationButton({ quotationId }: { quotationId: string }) {
  return (
    <LifecycleForm
      action={issueQuotationAction.bind(null, quotationId)}
      label="Issue Quotation"
      pendingLabel="Issuing…"
    />
  );
}

export function AcceptQuotationButton({ quotationId }: { quotationId: string }) {
  return (
    <LifecycleForm
      action={acceptQuotationAction.bind(null, quotationId)}
      label="Mark Accepted"
      pendingLabel="Accepting…"
    />
  );
}

export function DeclineQuotationButton({ quotationId }: { quotationId: string }) {
  return (
    <LifecycleForm
      action={declineQuotationAction.bind(null, quotationId)}
      label="Mark Declined"
      pendingLabel="Declining…"
      variant="secondary"
      confirmTitle="Mark this quotation declined?"
      confirmDescription="The issued quotation content stays available. You can still void it later."
      confirmLabel="Mark Declined"
    />
  );
}

export function VoidQuotationButton({ quotationId }: { quotationId: string }) {
  return (
    <LifecycleForm
      action={voidQuotationAction.bind(null, quotationId)}
      label="Void Quotation"
      pendingLabel="Voiding…"
      variant="secondary"
      confirmTitle="Void this quotation?"
      confirmDescription="The issued content stays available for reference. This cannot be undone."
      confirmLabel="Void Quotation"
      tone="danger"
    />
  );
}

function LifecycleForm({
  action,
  label,
  pendingLabel,
  variant = "primary",
  confirmTitle,
  confirmDescription,
  confirmLabel,
  tone,
}: {
  action: (state: FormState, payload: FormData) => Promise<FormState>;
  label: string;
  pendingLabel: string;
  variant?: "primary" | "secondary";
  confirmTitle?: string;
  confirmDescription?: string;
  confirmLabel?: string;
  tone?: "danger" | "default";
}) {
  const confirm = useConfirm();
  const [state, formAction, pending] = useActionState(action, initial);
  const [busy, startTransition] = useTransition();

  return (
    <form
      className="contents"
      onSubmit={(event) => {
        event.preventDefault();
        const formData = new FormData(event.currentTarget);
        startTransition(async () => {
          if (confirmTitle) {
            const ok = await confirm({
              title: confirmTitle,
              description: confirmDescription,
              confirmLabel: confirmLabel ?? label,
              tone,
            });
            if (!ok) return;
          }
          await formAction(formData);
        });
      }}
    >
      {state.error ? <Alert tone="danger" title={state.error} /> : null}
      <Button type="submit" variant={variant} pending={pending || busy}>
        {pending || busy ? pendingLabel : label}
      </Button>
    </form>
  );
}
