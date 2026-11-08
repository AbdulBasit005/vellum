"use client";

import { useActionState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { saveContractAsTemplateAction } from "@/features/contracts/actions";
import type { FormState } from "@/lib/form-state";

const initial: FormState = {};

export function SaveContractAsTemplateForm({
  contractId,
  defaultName,
}: {
  contractId: string;
  defaultName: string;
}) {
  const bound = saveContractAsTemplateAction.bind(null, contractId);
  const [state, action, pending] = useActionState(bound, initial);

  return (
    <form action={action} className="grid max-w-xl gap-3 border border-line bg-paper-raised p-4">
      {state.error ? <Alert tone="danger" title={state.error} /> : null}
      <div>
        <h3 className="font-serif text-lg">Save as template</h3>
        <p className="text-sm text-ink-muted">
          Stores this contract’s enabled clauses under Your templates.
        </p>
      </div>
      <Field id="templateName" label="Template name">
        <Input id="templateName" name="templateName" required maxLength={120} defaultValue={defaultName} />
      </Field>
      <Button type="submit" variant="secondary" pending={pending}>
        {pending ? "Saving…" : "Save as template"}
      </Button>
    </form>
  );
}
