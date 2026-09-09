"use client";

import { useActionState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { completeSignatureAction } from "@/features/signatures/actions";
import { CONSENT_TEXT } from "@/features/signatures/schema";
import type { FormState } from "@/lib/form-state";

const initial: FormState = {};

export function SignAgreementForm({
  token,
  signerName,
}: {
  token: string;
  signerName: string;
}) {
  const bound = completeSignatureAction.bind(null, token);
  const [state, action, pending] = useActionState(bound, initial);

  return (
    <form id="portal-sign-form" action={action} className="grid gap-4">
      {state.error ? <Alert tone="danger" title={state.error} /> : null}
      <p className="text-sm text-ink-muted">
        Type <span className="font-medium text-ink">{signerName}</span> to confirm you are the named
        signer of this issued snapshot.
      </p>
      <Field id="typedName" label="Typed signature" error={state.fieldErrors?.typedName} hint="Must match the signer name on this invitation.">
        <Input
          id="typedName"
          name="typedName"
          required
          maxLength={120}
          autoComplete="name"
          autoCapitalize="words"
        />
      </Field>
      <div className="grid gap-1.5">
        <label className="flex items-start gap-2 text-sm text-ink">
          <input
            id="consent"
            name="consent"
            type="checkbox"
            value="on"
            className="mt-1 size-4 shrink-0 accent-seal"
            aria-invalid={state.fieldErrors?.consent ? true : undefined}
            aria-describedby={state.fieldErrors?.consent ? "consent-error" : "consent-hint"}
          />
          <span>{CONSENT_TEXT}</span>
        </label>
        <p id="consent-hint" className="text-sm text-ink-muted">
          Required before Vellum will record a signature.
        </p>
        {state.fieldErrors?.consent ? (
          <p id="consent-error" className="text-sm text-danger" role="alert">
            {state.fieldErrors.consent}
          </p>
        ) : null}
      </div>
      <Button type="submit" pending={pending}>
        {pending ? "Signing…" : "Sign this issued snapshot"}
      </Button>
    </form>
  );
}
