"use client";

import { useActionState } from "react";
import Link from "next/link";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  createOrganizationAction,
  signInAction,
  signUpAction,
  type FormState,
} from "@/features/auth/actions";

const initial: FormState = {};

export function SignInForm() {
  const [state, action, pending] = useActionState(signInAction, initial);

  return (
    <form action={action} className="grid gap-4">
      {state.error ? <Alert tone="danger" title={state.error} /> : null}
      <Field id="email" label="Email" error={state.fieldErrors?.email}>
        <Input
          id="email"
          name="email"
          type="email"
          autoComplete="email"
          required
          invalid={Boolean(state.fieldErrors?.email)}
        />
      </Field>
      <Field id="password" label="Password" error={state.fieldErrors?.password}>
        <Input
          id="password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
          minLength={8}
          invalid={Boolean(state.fieldErrors?.password)}
        />
      </Field>
      <Button type="submit" pending={pending}>
        {pending ? "Signing in…" : "Sign in"}
      </Button>
      <p className="text-sm text-ink-muted">
        New here?{" "}
        <Link href="/sign-up" className="text-seal underline-offset-2 hover:underline">
          Create an account
        </Link>
      </p>
    </form>
  );
}

export function SignUpForm() {
  const [state, action, pending] = useActionState(signUpAction, initial);

  return (
    <form action={action} className="grid gap-4">
      {state.error ? <Alert tone="danger" title={state.error} /> : null}
      <Field id="name" label="Full name" error={state.fieldErrors?.name}>
        <Input
          id="name"
          name="name"
          type="text"
          autoComplete="name"
          required
          invalid={Boolean(state.fieldErrors?.name)}
        />
      </Field>
      <Field id="email" label="Email" error={state.fieldErrors?.email}>
        <Input
          id="email"
          name="email"
          type="email"
          autoComplete="email"
          required
          invalid={Boolean(state.fieldErrors?.email)}
        />
      </Field>
      <Field
        id="password"
        label="Password"
        hint="At least 8 characters."
        error={state.fieldErrors?.password}
      >
        <Input
          id="password"
          name="password"
          type="password"
          autoComplete="new-password"
          required
          minLength={8}
          invalid={Boolean(state.fieldErrors?.password)}
        />
      </Field>
      <Button type="submit" pending={pending}>
        {pending ? "Creating account…" : "Create account"}
      </Button>
      <p className="text-sm text-ink-muted">
        Already have an account?{" "}
        <Link href="/sign-in" className="text-seal underline-offset-2 hover:underline">
          Sign in
        </Link>
      </p>
    </form>
  );
}

export function CreateOrganizationForm() {
  const [state, action, pending] = useActionState(createOrganizationAction, initial);

  return (
    <form action={action} className="grid gap-4">
      {state.error ? <Alert tone="danger" title={state.error} /> : null}
      <Field id="name" label="Organization name" error={state.fieldErrors?.name}>
        <Input
          id="name"
          name="name"
          type="text"
          autoComplete="organization"
          required
          placeholder="Northwind Legal…"
          invalid={Boolean(state.fieldErrors?.name)}
        />
      </Field>
      <Button type="submit" pending={pending}>
        {pending ? "Creating organization…" : "Create organization"}
      </Button>
    </form>
  );
}
