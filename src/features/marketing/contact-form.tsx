"use client";

import { useId, useState, type FormEvent } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";

const TOPICS = ["General inquiry", "Sales", "Support", "Partnership"] as const;

export function ContactForm() {
  const formId = useId();
  const [submitted, setSubmitted] = useState(false);
  const [errors, setErrors] = useState<{ name?: string; email?: string; message?: string }>({});

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const name = String(data.get("name") ?? "").trim();
    const email = String(data.get("email") ?? "").trim();
    const message = String(data.get("message") ?? "").trim();
    const next: { name?: string; email?: string; message?: string } = {};
    if (!name) next.name = "Enter your name.";
    if (!email || !email.includes("@")) next.email = "Enter a valid email.";
    if (!message) next.message = "Enter a message.";
    setErrors(next);
    if (Object.keys(next).length > 0) {
      const first = Object.keys(next)[0];
      event.currentTarget.querySelector<HTMLElement>(`#${first}`)?.focus();
      return;
    }
    setSubmitted(true);
  }

  if (submitted) {
    return (
      <Alert
        tone="info"
        title="This form is not connected yet"
      >
        Nothing was sent. Vellum does not have a public contact inbox wired. Create a workspace if you want to try the
        product, or check back when a contact address is published.
      </Alert>
    );
  }

  return (
    <form className="grid max-w-xl gap-4" onSubmit={onSubmit} noValidate>
      <Field id="name" label="Name" error={errors.name}>
        <Input id="name" name="name" autoComplete="name" required />
      </Field>
      <Field id="email" label="Email" error={errors.email}>
        <Input id="email" name="email" type="email" autoComplete="email" required />
      </Field>
      <Field id="topic" label="Topic" hint="Choose the closest match. This form still does not send email.">
        <Select id="topic" name="topic" defaultValue="General inquiry">
          {TOPICS.map((topic) => (
            <option key={topic} value={topic}>
              {topic}
            </option>
          ))}
        </Select>
      </Field>
      <Field id="message" label="Message" error={errors.message}>
        <Textarea id="message" name="message" rows={6} required />
      </Field>
      <Button type="submit">Send message</Button>
      <p id={`${formId}-note`} className="text-sm text-ink-muted">
        Submissions are not emailed or stored. This page is marketing UI only.
      </p>
    </form>
  );
}
