import { ConsoleEmailProvider } from "@/server/email/memory";
import { ResendEmailProvider } from "@/server/email/resend";
import type { EmailProvider } from "@/server/email/types";
import { log } from "@/server/log";

let override: EmailProvider | null = null;

function defaultFrom() {
  return process.env.EMAIL_FROM?.trim() || "Vellum <noreply@localhost>";
}

function emailDriver() {
  return (process.env.EMAIL_PROVIDER ?? "console").trim().toLowerCase();
}

/** Call at boot / health. Console is allowed only outside production. */
export function assertEmailConfiguration() {
  const driver = emailDriver();
  if (process.env.NODE_ENV !== "production") return;
  if (driver === "console" || !driver) {
    throw new Error("EMAIL_PROVIDER must not be console in production. Set EMAIL_PROVIDER=resend and RESEND_API_KEY.");
  }
  if (driver === "resend" && !process.env.RESEND_API_KEY?.trim()) {
    throw new Error("RESEND_API_KEY is required when EMAIL_PROVIDER=resend.");
  }
}

export function getEmailProvider(): EmailProvider {
  if (override) return override;
  const driver = emailDriver();
  if (driver === "resend") {
    const apiKey = process.env.RESEND_API_KEY?.trim();
    if (!apiKey) {
      throw new Error("RESEND_API_KEY is required when EMAIL_PROVIDER=resend.");
    }
    return new ResendEmailProvider(apiKey, defaultFrom());
  }
  if (process.env.NODE_ENV === "production") {
    log.error("refusing console email provider in production");
    throw new Error("EMAIL_PROVIDER=console is not allowed in production.");
  }
  return new ConsoleEmailProvider();
}

/** True when outbound mail is handed to a provider that delivers to real inboxes. */
export function emailDeliversToInbox() {
  if (override) return override.name === "resend";
  return emailDriver() === "resend";
}

export function setEmailProviderForTests(provider: EmailProvider | null) {
  override = provider;
}

export type { EmailProvider, SendEmailInput, SendEmailResult } from "@/server/email/types";
export { ConsoleEmailProvider, FailingEmailProvider, MemoryEmailProvider } from "@/server/email/memory";
