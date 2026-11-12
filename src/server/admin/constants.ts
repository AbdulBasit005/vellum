export const ADMIN_IDLE_TIMEOUT_MS = 30 * 60 * 1000;
export const ADMIN_ABSOLUTE_TIMEOUT_MS = 8 * 60 * 60 * 1000;
export const ADMIN_STEP_UP_WINDOW_MS = 5 * 60 * 1000;
export const ADMIN_MAX_FAILED_ATTEMPTS = 5;
export const ADMIN_LOCKOUT_MS = 30 * 60 * 1000;

/** Production cookie (requires HTTPS, Path=/, no Domain). */
export const ADMIN_COOKIE_HOST = "__Host-vellum_admin_session";
/** Dev / non-HTTPS fallback (still httpOnly + SameSite=Strict). */
export const ADMIN_COOKIE_DEV = "vellum_admin_session";

export function adminSessionCookieName() {
  return process.env.NODE_ENV === "production" ? ADMIN_COOKIE_HOST : ADMIN_COOKIE_DEV;
}
