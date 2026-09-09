"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { useToast } from "@/components/ui/toast";
import {
  cancelContractAction,
  completeContractAction,
  issueContractAction,
  reviseContractAction,
} from "@/features/contracts/actions";
import type { FormState } from "@/lib/form-state";

export function IssueVersionButton({ contractId }: { contractId: string }) {
  return (
    <LifecycleButton
      action={issueContractAction.bind(null, contractId)}
      label="Issue version"
      pendingLabel="Issuing…"
      successLabel="Version issued"
    />
  );
}

export function ReviseVersionButton({ contractId }: { contractId: string }) {
  return (
    <LifecycleButton
      action={reviseContractAction.bind(null, contractId)}
      label="Create new version"
      pendingLabel="Creating…"
      successLabel="New version created"
      variant="secondary"
    />
  );
}

export function CompleteContractButton({ contractId }: { contractId: string }) {
  return (
    <LifecycleButton
      action={completeContractAction.bind(null, contractId)}
      label="Mark complete"
      pendingLabel="Saving…"
      successLabel="Contract marked complete"
      variant="secondary"
      confirmTitle="Mark this contract complete?"
      confirmDescription="This cannot be undone."
      confirmLabel="Mark complete"
    />
  );
}

export function CancelContractButton({ contractId }: { contractId: string }) {
  return (
    <LifecycleButton
      action={cancelContractAction.bind(null, contractId)}
      label="Cancel contract"
      pendingLabel="Cancelling…"
      successLabel="Contract cancelled"
      variant="secondary"
      confirmTitle="Cancel this contract?"
      confirmDescription="This cannot be undone."
      confirmLabel="Cancel contract"
      tone="danger"
    />
  );
}

function LifecycleButton({
  action,
  label,
  pendingLabel,
  successLabel,
  variant = "primary",
  confirmTitle,
  confirmDescription,
  confirmLabel,
  tone,
}: {
  action: (state: FormState, payload: FormData) => Promise<FormState>;
  label: string;
  pendingLabel: string;
  successLabel: string;
  variant?: "primary" | "secondary";
  confirmTitle?: string;
  confirmDescription?: string;
  confirmLabel?: string;
  tone?: "danger" | "default";
}) {
  const router = useRouter();
  const confirm = useConfirm();
  const pushToast = useToast();
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  return (
    <div className="contents">
      {error ? <Alert tone="danger" title={error} /> : null}
      <Button
        type="button"
        variant={variant}
        pending={pending}
        onClick={() => {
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
            startTransition(async () => {
              const result = await action({}, new FormData());
              if (result.error) {
                setError(result.error);
                return;
              }
              setError(null);
              router.refresh();
              pushToast({ title: successLabel, tone: "success" });
            });
          })();
        }}
      >
        {pending ? pendingLabel : label}
      </Button>
    </div>
  );
}
