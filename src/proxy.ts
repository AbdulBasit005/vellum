import NextAuth from "next-auth";
import { authConfig } from "@/lib/auth.config";

const { auth } = NextAuth(authConfig);

export const proxy = auth;

export const config = {
  matcher: [
    "/dashboard",
    "/dashboard/:path*",
    "/clients/:path*",
    "/contracts/:path*",
    "/templates/:path*",
    "/invoices/:path*",
    "/quotations/:path*",
    "/payments/:path*",
    "/employees/:path*",
    "/documents/:path*",
    "/activity",
    "/activity/:path*",
    "/notifications",
    "/notifications/:path*",
    "/settings/:path*",
    "/onboarding",
    "/onboarding/:path*",
    "/sign-in",
    "/sign-up",
  ],
};
