import { auth } from "@/lib/auth";
import type { ApiAuthIdentity } from "@/server/api-auth";

/** Cookie identity only. JWT role is omitted and must not be used for authorization. */
export async function apiIdentityFromAuth(): Promise<ApiAuthIdentity | null> {
  const session = await auth();
  if (!session?.user?.id) return null;

  return {
    userId: session.user.id,
    userName: session.user.name,
    userEmail: session.user.email,
    organizationId: session.organizationId,
    organizationName: session.organizationName,
  };
}
