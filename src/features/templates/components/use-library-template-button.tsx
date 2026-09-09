"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { installLibraryTemplateAction } from "@/features/templates/actions";
import type { FormState } from "@/lib/form-state";

const initial: FormState = {};

export function UseLibraryTemplateButton({ sourceKey }: { sourceKey: string }) {
  const [state, action, pending] = useActionState(installLibraryTemplateAction, initial);

  return (
    <form action={action} className="grid gap-2">
      <input type="hidden" name="sourceKey" value={sourceKey} />
      {state.error ? (
        <p className="text-sm text-danger" role="alert">
          {state.error}
        </p>
      ) : null}
      <Button type="submit" pending={pending}>
        {pending ? "Opening…" : "Use template"}
      </Button>
    </form>
  );
}
