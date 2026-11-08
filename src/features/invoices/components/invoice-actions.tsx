"use client";

import { useActionState, useTransition } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { issueInvoiceAction, voidInvoiceAction } from "@/features/invoices/actions";
import type { FormState } from "@/lib/form-state";

const initial: FormState = {};

export function IssueInvoiceButton({ invoiceId }: { invoiceId: string }) {
  return (
    <LifecycleForm
      action={issueInvoiceAction.bind(null, invoiceId)}
      label="Issue invoice"
      pendingLabel="Issuing…"
    />
  );
}

export function VoidInvoiceButton({ invoiceId }: { invoiceId: string }) {
  return (
    <LifecycleForm
      action={voidInvoiceAction.bind(null, invoiceId)}
      label="Void invoice"
      pendingLabel="Voiding…"
      variant="secondary"
      confirmTitle="Void this invoice?"
      confirmDescription="The issued snapshot stays available. This cannot be undone."
      confirmLabel="Void invoice"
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
    <div className="flex min-w-0 flex-col items-stretch gap-2 sm:items-end">
      {state.error ? <Alert tone="danger" title={state.error} /> : null}
      <form
        onSubmit={(event) => {
          event.preventDefault();
          const formData = new FormData(event.currentTarget);
          void (async () => {
            if (confirmTitle) {
              const ok = await confirm({
                title: confirmTitle,
                description: confirmDescription,
                confirmLabel: confirmLabel ?? label,
                tone,
              });
              if (!ok) return;
            }
            // Keep the server action inside a sync transition so redirects resolve.
            startTransition(() => {
              formAction(formData);
            });
          })();
        }}
      >
        <Button type="submit" variant={variant} pending={pending || busy}>
          {pending || busy ? pendingLabel : label}
        </Button>
      </form>
    </div>
  );
}
