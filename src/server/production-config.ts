import { assertEmailConfiguration } from "@/server/email";
import { appOrigin } from "@/server/app-origin";
import { log } from "@/server/log";
import { assertAdminProductionConfig } from "@/server/admin/config";

/**
 * Fail fast in production when critical deploy config is missing.
 * Does not change product behavior — only validates environment.
 */
export function assertProductionConfig() {
  if (process.env.NODE_ENV !== "production") return;

  const secret = process.env.AUTH_SECRET?.trim();
  if (!secret || secret.length < 32) {
    throw new Error("AUTH_SECRET must be set to at least 32 characters in production.");
  }

  assertEmailConfiguration();
  appOrigin();
  assertAdminProductionConfig();
}

export type EmailHealth = "ok" | "misconfigured" | "skipped";

/** Health probe helper — never returns secrets or provider details. */
export function emailConfigHealth(): EmailHealth {
  if (process.env.NODE_ENV !== "production") return "skipped";
  try {
    assertEmailConfiguration();
    return "ok";
  } catch (error) {
    log.warn("email configuration unhealthy", {
      message: error instanceof Error ? error.message.slice(0, 120) : "unknown",
    });
    return "misconfigured";
  }
}
