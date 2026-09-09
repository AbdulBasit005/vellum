"use client";

import { useActionState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { CopyButton } from "@/components/ui/copy-button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  createSigningRequestAction,
  type InviteFormState,
} from "@/features/portal/org-actions";

const initial: InviteFormState = {};

export function SendPortalInviteForm({
  contractId,
  defaultName,
  defaultEmail,
  deliversToInbox,
}: {
  contractId: string;
  defaultName: string;
  defaultEmail: string;
  deliversToInbox: boolean;
}) {
  const bound = createSigningRequestAction.bind(null, contractId);
  const [state, action, pending] = useActionState(bound, initial);

  return (
    <form id="portal-invite-form" action={action} className="grid max-w-xl gap-4">
      {state.error ? <Alert tone="danger" title={state.error} /> : null}
      {state.portalUrl ? (
        <div className="grid gap-2 rounded-[var(--radius-md)] border border-success/30 bg-success-soft px-3 py-2.5 text-success">
          <p className="text-sm font-medium">
            {deliversToInbox && state.sentTo
              ? `Invitation emailed to ${state.sentTo}. The private link is shown once.`
              : state.sentTo
                ? `Invitation created for ${state.sentTo}. Copy the private link — development mail is logged on the server, not delivered to inboxes.`
                : "Invitation created. The private link is shown once."}
          </p>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <Input
              id="portal-invite-link"
              readOnly
              value={state.portalUrl}
              aria-label="Client portal link"
              className="bg-paper-raised text-ink"
              onFocus={(event) => event.currentTarget.select()}
            />
            <CopyButton value={state.portalUrl} label="Copy link" />
          </div>
        </div>
      ) : null}
      <Field
        id="signerName"
        label="Signer name"
        hint="The person who will review and sign. You can change this."
        error={state.fieldErrors?.signerName}
      >
        <Input id="signerName" name="signerName" required maxLength={120} defaultValue={defaultName} autoComplete="name" />
      </Field>
      <Field
        id="signerEmail"
        label="Signer email"
        hint={
          deliversToInbox
            ? "Defaults to the client's email. Change it if the signer uses a different inbox. Vellum emails the portal link to this address."
            : "Defaults to the client's email. Copy the private link after sending — this environment logs mail to the server instead of delivering it."
        }
        error={state.fieldErrors?.signerEmail}
      >
        <Input
          id="signerEmail"
          name="signerEmail"
          type="email"
          required
          maxLength={200}
          defaultValue={defaultEmail}
          autoComplete="email"
        />
      </Field>
      <Field id="expiresInDays" label="Expires in (days)" hint="1–90. Default 14." error={state.fieldErrors?.expiresInDays}>
        <Input id="expiresInDays" name="expiresInDays" inputMode="numeric" defaultValue="14" />
      </Field>
      <Button type="submit" pending={pending}>
        {pending ? "Sending…" : "Send invitation"}
      </Button>
    </form>
  );
}

