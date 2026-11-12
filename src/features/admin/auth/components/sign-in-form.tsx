"use client";

import { useActionState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { adminSignInAction } from "@/features/admin/auth/actions";
import type { FormState } from "@/lib/form-state";

const initial: FormState = {};

export function AdminSignInForm() {
  const [state, action, pending] = useActionState(adminSignInAction, initial);

  return (
    <form action={action} className="grid gap-4">
      {state.error ? <Alert tone="danger" title={state.error} /> : null}
      <Field id="email" label="Email" error={state.fieldErrors?.email}>
        <Input
          id="email"
          name="email"
          type="email"
          autoComplete="username"
          required
          maxLength={320}
        />
      </Field>
      <Field id="password" label="Password" error={state.fieldErrors?.password}>
        <Input
          id="password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
          maxLength={200}
        />
      </Field>
      <Field
        id="totpCode"
        label="Authenticator code"
        hint="Or a one-time recovery code."
        error={state.fieldErrors?.totpCode}
      >
        <Input
          id="totpCode"
          name="totpCode"
          inputMode="numeric"
          autoComplete="one-time-code"
          required
          maxLength={64}
        />
      </Field>
      <Button type="submit" pending={pending}>
        {pending ? "Signing in…" : "Sign in"}
      </Button>
    </form>
  );
}
