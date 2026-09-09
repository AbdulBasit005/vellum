import { log } from "@/server/log";

/**
 * Public application origin for links in emails (no trailing slash).
 * Production must set APP_ORIGIN (or AUTH_URL). Never silently use localhost in production.
 */
export function appOrigin(): string {
  const explicit = process.env.APP_ORIGIN?.trim().replace(/\/$/, "");
  if (explicit) return explicit;

  const authUrl = process.env.AUTH_URL?.trim().replace(/\/$/, "");
  if (authUrl && !isLocalhost(authUrl)) return authUrl;

  if (process.env.NODE_ENV === "production") {
    log.error("APP_ORIGIN is required in production for email and invite links");
    throw new Error("APP_ORIGIN must be set in production.");
  }

  return authUrl || "http://localhost:3000";
}

function isLocalhost(url: string) {
  try {
    const host = new URL(url).hostname;
    return host === "localhost" || host === "127.0.0.1" || host === "::1";
  } catch {
    return false;
  }
}
