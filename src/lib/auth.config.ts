import type { NextAuthConfig } from "next-auth";

const protectedPrefixes = [
  "/dashboard",
  "/clients",
  "/contracts",
  "/templates",
  "/invoices",
  "/quotations",
  "/payments",
  "/employees",
  "/documents",
  "/settings",
  "/onboarding",
];

function isProtectedPath(pathname: string): boolean {
  return protectedPrefixes.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}

export const authConfig = {
  pages: {
    signIn: "/sign-in",
  },
  session: {
    strategy: "jwt",
  },
  providers: [],
  callbacks: {
    authorized({ auth, request }) {
      const { pathname } = request.nextUrl;
      const isSignedIn = Boolean(auth?.user?.id);

      if (isProtectedPath(pathname) && !isSignedIn) {
        return false;
      }

      if (isSignedIn && (pathname === "/sign-in" || pathname === "/sign-up")) {
        const destination = auth?.organizationId ? "/dashboard" : "/onboarding";
        return Response.redirect(new URL(destination, request.nextUrl));
      }

      return true;
    },
    session({ session, token }) {
      session.user.id = String(token.userId ?? token.sub ?? "");
      session.organizationId =
        typeof token.organizationId === "string" ? token.organizationId : null;
      session.organizationName =
        typeof token.organizationName === "string" ? token.organizationName : null;
      session.role = null;
      return session;
    },
  },
} satisfies NextAuthConfig;
