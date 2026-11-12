/**
 * Admin surface is host-isolated by default.
 * Customer routes on ADMIN_HOST → 404; admin routes elsewhere → 404.
 *
 * Single-host mode (Vercel one-domain): when ADMIN_SINGLE_HOST=true, or when
 * ADMIN_HOST matches APP_ORIGIN's hostname, both surfaces share one host and
 * isolation is skipped (admin still requires PlatformAdmin auth).
 */

export function adminHostConfigured(): string | null {
  const host = process.env.ADMIN_HOST?.trim().toLowerCase();
  return host || null;
}

/** Strip port for comparison (admin.example.com:443 → admin.example.com). */
export function normalizeHostHeader(hostHeader: string | null | undefined): string {
  if (!hostHeader) return "";
  return hostHeader.trim().toLowerCase().split(":")[0] ?? "";
}

export function appOriginHost(): string | null {
  const origin = process.env.APP_ORIGIN?.trim();
  if (!origin) return null;
  try {
    return normalizeHostHeader(new URL(origin).host);
  } catch {
    return null;
  }
}

/** Same public hostname for app + admin (typical Vercel *.vercel.app bootstrap). */
export function isSingleHostAdminMode(): boolean {
  const flag = process.env.ADMIN_SINGLE_HOST?.trim().toLowerCase();
  if (flag === "1" || flag === "true" || flag === "yes") return true;
  const admin = adminHostConfigured();
  const appHost = appOriginHost();
  if (!admin || !appHost) return false;
  return normalizeHostHeader(admin) === appHost;
}

export function isAdminHostRequest(hostHeader: string | null | undefined): boolean {
  const configured = adminHostConfigured();
  if (!configured) {
    // Dev convenience: when unset and not production, treat as non-admin host
    // so /admin is blocked unless ADMIN_HOST is set.
    return false;
  }
  return normalizeHostHeader(hostHeader) === normalizeHostHeader(configured);
}

export function isAdminPath(pathname: string): boolean {
  return (
    pathname === "/admin" ||
    pathname.startsWith("/admin/") ||
    pathname === "/api/admin" ||
    pathname.startsWith("/api/admin/")
  );
}

/**
 * On the admin host, `/` is the portal entry — redirect to `/admin`.
 * Build the Location from the Host header — never from AUTH_URL / req.url
 * (NextAuth may rewrite those to APP_ORIGIN).
 */
export function adminHostRootRedirect(
  hostHeader: string | null | undefined,
  pathname: string,
  _requestUrl?: string,
): Response | null {
  void _requestUrl;
  if (isSingleHostAdminMode()) return null;
  if (!isAdminHostRequest(hostHeader)) return null;
  if (pathname !== "/" && pathname !== "") return null;
  const host = normalizeHostHeader(hostHeader);
  if (!host) return null;
  return Response.redirect(`https://${host}/admin`, 307);
}

/**
 * Returns a Response when the request must be rejected for host isolation.
 * Returns null when the request may proceed.
 */
export function adminHostGateResponse(
  hostHeader: string | null | undefined,
  pathname: string,
): Response | null {
  if (isSingleHostAdminMode()) {
    return null;
  }

  const onAdminHost = isAdminHostRequest(hostHeader);
  const adminPath = isAdminPath(pathname);

  // Admin subdomain is admin-only. Customer marketing/app routes 404 here.
  if (onAdminHost && !adminPath) {
    return new Response("Not Found", { status: 404 });
  }
  // Customer host must never expose the admin portal.
  if (!onAdminHost && adminPath) {
    return new Response("Not Found", { status: 404 });
  }
  return null;
}

export function parseAllowedIps(): string[] | null {
  const raw = process.env.ADMIN_ALLOWED_IPS?.trim();
  if (!raw) return null;
  return raw
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean);
}

export function isIpAllowed(ip: string, allowlist: string[] | null): boolean {
  if (!allowlist || allowlist.length === 0) return true;
  if (!ip || ip === "unknown") return false;
  return allowlist.includes(ip);
}
