/**
 * Production assertions for the admin surface.
 * Called from assertProductionConfig — never logs secret values.
 */
export function assertAdminProductionConfig() {
  if (process.env.NODE_ENV !== "production") return;

  const host = process.env.ADMIN_HOST?.trim();
  // Allow boot without admin until the surface is configured (paths stay 404).
  if (!host) return;

  const sessionSecret = process.env.ADMIN_SESSION_SECRET?.trim();
  if (!sessionSecret || sessionSecret.length < 32) {
    throw new Error("ADMIN_SESSION_SECRET must be at least 32 characters when ADMIN_HOST is set.");
  }

  const totpKey = process.env.ADMIN_TOTP_ENCRYPTION_KEY?.trim();
  if (!totpKey || totpKey.length < 32) {
    throw new Error("ADMIN_TOTP_ENCRYPTION_KEY must be at least 32 characters when ADMIN_HOST is set.");
  }

  // Optional allowlist — if set, must be non-empty comma list.
  const ips = process.env.ADMIN_ALLOWED_IPS?.trim();
  if (ips !== undefined && ips.length === 0) {
    throw new Error("ADMIN_ALLOWED_IPS is set but empty.");
  }
}
