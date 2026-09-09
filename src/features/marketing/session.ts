import { cache } from "react";
import { cookies } from "next/headers";
import { cookieLooksLikeAuthSession } from "@/features/marketing/session-cookie";

/**
 * Public marketing pages must not call `auth()`.
 * NextAuth's JWT callback can refresh membership and re-sign the cookie; a
 * Set-Cookie makes the App Router refetch the RSC payload in a loop, so
 * marketing routes never finish rendering for signed-in visitors.
 *
 * Cookie presence is enough: Open workspace goes to `/dashboard`, and the app
 * layout sends users without an organization to onboarding.
 */
export const getMarketingWorkspaceHref = cache(async () => {
  const jar = await cookies();
  const signedIn = jar.getAll().some((cookie) => cookieLooksLikeAuthSession(cookie.name));
  return signedIn ? "/dashboard" : null;
});
