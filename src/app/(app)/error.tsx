"use client";

import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";

export default function AppError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="grid max-w-lg gap-4">
      <Alert
        tone="danger"
        title="Something went wrong"
      >
        Unable to load this page right now. Try again. If it keeps happening, sign out and sign back in.
      </Alert>
      <Button type="button" variant="secondary" onClick={reset}>
        Try again
      </Button>
    </div>
  );
}
