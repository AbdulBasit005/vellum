import NextAuth from "next-auth";
import { NextResponse } from "next/server";
import { authConfig } from "@/lib/auth.config";
import { adminHostGateResponse, isAdminPath } from "@/server/admin/host";

const { auth } = NextAuth(authConfig);

/**
 * Host isolation first: admin routes only on ADMIN_HOST; customer routes never on ADMIN_HOST.
 * Then NextAuth for customer session gates. Admin auth is cookie + DB (not NextAuth).
 */
export const proxy = auth((req) => {
  const pathname = req.nextUrl.pathname;
  const blocked = adminHostGateResponse(req.headers.get("host"), pathname);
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
    /*
     * Broad match so ADMIN_HOST isolation covers marketing and APIs too.
     * Skip Next internals and common static assets.
     */
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};
