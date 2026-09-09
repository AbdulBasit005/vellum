"use client";

import { useActionState, useTransition } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { useConfirm } from "@/components/ui/confirm-dialog";
import {
  archiveTemplateAction,
  publishTemplateAction,
  reviseTemplateAction,
} from "@/features/templates/actions";
import type { FormState } from "@/lib/form-state";

const initial: FormState = {};

export function PublishTemplateButton({ templateId }: { templateId: string }) {
  return (
    <LifecycleForm
      action={publishTemplateAction.bind(null, templateId)}
      label="Publish template"
      pendingLabel="Publishing…"
    />
  );
}

export function ReviseTemplateButton({ templateId }: { templateId: string }) {
  return (
    <LifecycleForm
      action={reviseTemplateAction.bind(null, templateId)}
      label="Create new version"
      pendingLabel="Creating…"
      variant="secondary"
      confirmTitle="Create a new draft version?"
      confirmDescription="Existing contracts stay on the published snapshot."
      confirmLabel="Create new version"
    />
  );
}

export function ArchiveTemplateButton({ templateId }: { templateId: string }) {
  return (
    <LifecycleForm
      action={archiveTemplateAction.bind(null, templateId)}
      label="Archive template"
      pendingLabel="Archiving…"
      variant="secondary"
      confirmTitle="Archive this template?"
      confirmDescription="It can no longer be used to create contracts."
      confirmLabel="Archive template"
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
