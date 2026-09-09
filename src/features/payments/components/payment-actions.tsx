"use client";

import { useActionState, useTransition } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { Field } from "@/components/ui/field";
import { Textarea } from "@/components/ui/textarea";
import { reversePaymentAction } from "@/features/payments/actions";
import type { FormState } from "@/lib/form-state";

const initial: FormState = {};

export function ReversePaymentButton({ paymentId }: { paymentId: string }) {
  const confirm = useConfirm();
  const bound = reversePaymentAction.bind(null, paymentId);
  const [state, formAction, pending] = useActionState(bound, initial);
  const [busy, startTransition] = useTransition();

  return (
    <form
      className="grid gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        const formData = new FormData(event.currentTarget);
        startTransition(async () => {
          const ok = await confirm({
            title: "Reverse this payment?",
            description: "The receipt stays on file. This cannot be undone.",
            confirmLabel: "Reverse payment",
            tone: "danger",
          });
          if (!ok) return;
          await formAction(formData);
        });
      }}
    >
      {state.error ? <Alert tone="danger" title={state.error} /> : null}
      <Field id="reason" label="Reversal reason" error={state.fieldErrors?.reason}>
        <Textarea id="reason" name="reason" rows={2} maxLength={500} />
      </Field>
      <Button type="submit" variant="secondary" pending={pending || busy}>
        {pending || busy ? "Reversing…" : "Reverse payment"}
      </Button>
    </form>
  );
}
