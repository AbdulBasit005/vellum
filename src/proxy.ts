import NextAuth from "next-auth";
import { NextResponse } from "next/server";
import { authConfig } from "@/lib/auth.config";
import {
  adminHostGateResponse,
  adminHostRootRedirect,
  isAdminPath,
} from "@/server/admin/host";

const { auth } = NextAuth(authConfig);

/**
 * Host isolation first:
 * - admin.nexelix.co → admin portal only (`/` → `/admin`)
 * - vellum.nexelix.co → customer app only (`/admin` → 404)
 * Admin auth is cookie + DB (not NextAuth).
 */
export const proxy = auth((req) => {
  const host = req.headers.get("host");
  const pathname = req.nextUrl.pathname;

  const rootRedirect = adminHostRootRedirect(host, pathname, req.url);
  if (rootRedirect) return rootRedirect;

  const blocked = adminHostGateResponse(host, pathname);
  if (blocked) return blocked;

  if (isAdminPath(pathname)) {
    const response = NextResponse.next();
    response.headers.set("X-Robots-Tag", "noindex, nofollow");
    return response;
  }

  return NextResponse.next();
});

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};
