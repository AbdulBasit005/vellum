"use client";

import { useTransition } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { acceptInvitationAction } from "@/features/members/actions";
import { useState } from "react";

export function AcceptInvitationButton({ token }: { token: string }) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  return (
    <div className="grid gap-3">
      {error ? <Alert tone="danger" title={error} /> : null}
      <Button
        type="button"
        pending={pending}
        onClick={() => {
          startTransition(async () => {
            const result = await acceptInvitationAction(token);
            if (result.error) setError(result.error);
          });
        }}
      >
        Accept invitation
      </Button>
    </div>
  );
}
