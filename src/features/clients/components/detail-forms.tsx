"use client";

import { useActionState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  addContactAction,
  addNoteAction,
  uploadClientDocumentAction,
} from "@/features/clients/actions";
import type { FormState } from "@/lib/form-state";

const initial: FormState = {};

export function AddContactForm({ clientId }: { clientId: string }) {
  const bound = addContactAction.bind(null, clientId);
  const [state, action, pending] = useActionState(bound, initial);

  return (
    <form action={action} className="grid gap-3 border border-line bg-paper-raised p-3 md:grid-cols-2">
      {state.error ? <Alert tone="danger" title={state.error} /> : null}
      <Field id="contact-name" label="Name" error={state.fieldErrors?.name}>
        <Input id="contact-name" name="name" required maxLength={80} autoComplete="name" />
      </Field>
      <Field id="contact-title" label="Title" error={state.fieldErrors?.title}>
        <Input id="contact-title" name="title" maxLength={200} autoComplete="organization-title" />
      </Field>
      <Field id="contact-email" label="Email" error={state.fieldErrors?.email}>
        <Input
          id="contact-email"
          name="email"
          type="email"
          maxLength={200}
          spellCheck={false}
          autoComplete="email"
        />
      </Field>
      <Field id="contact-phone" label="Phone" error={state.fieldErrors?.phone}>
        <Input id="contact-phone" name="phone" type="tel" maxLength={80} autoComplete="tel" />
      </Field>
      <label className="flex items-center gap-2 text-sm md:col-span-2">
        <input type="checkbox" name="isPrimary" className="size-4" />
        Primary contact
      </label>
      <div className="md:col-span-2">
        <Button type="submit" pending={pending}>
          {pending ? "Adding…" : "Add contact"}
        </Button>
      </div>
    </form>
  );
}

export function AddNoteForm({ clientId }: { clientId: string }) {
  const bound = addNoteAction.bind(null, clientId);
  const [state, action, pending] = useActionState(bound, initial);

  return (
    <form action={action} className="grid gap-3 border border-line bg-paper-raised p-3">
      {state.error ? <Alert tone="danger" title={state.error} /> : null}
      <Field id="note-body" label="Note" error={state.fieldErrors?.body}>
        <Textarea id="note-body" name="body" required rows={3} maxLength={4000} />
      </Field>
      <Button type="submit" pending={pending}>
        {pending ? "Saving…" : "Add note"}
      </Button>
    </form>
  );
}

export function UploadDocumentForm({ clientId }: { clientId: string }) {
  const bound = uploadClientDocumentAction.bind(null, clientId);
  const [state, action, pending] = useActionState(bound, initial);

  return (
    <form action={action} className="grid gap-3 border border-line bg-paper-raised p-3">
      {state.error ? <Alert tone="danger" title={state.error} /> : null}
      <Field id="file" label="File" hint="PDF, Word, PNG, JPEG, or text. 10 MB maximum.">
        <Input id="file" name="file" type="file" required />
      </Field>
      <Button type="submit" pending={pending}>
        {pending ? "Uploading…" : "Upload document"}
      </Button>
    </form>
  );
}
