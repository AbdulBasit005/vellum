import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import type { JWT } from "next-auth/jwt";
import { compare } from "bcryptjs";
import { headers } from "next/headers";
import { z } from "zod";
import { authConfig } from "@/lib/auth.config";
import { db } from "@/lib/db";
import { isRole } from "@/lib/permissions";
import { checkSignInRateLimit, clearSignInIdentity, recordSignInFailure } from "@/server/rate-limit";

const credentialsSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8).max(128),
});

/** How long JWT membership claims stay valid before a DB refresh. */
const MEMBERSHIP_JWT_TTL_MS = 60_000;

async function membershipForUser(userId: string) {
  return db.membership.findFirst({
    where: { userId, status: "ACTIVE" },
    include: { organization: true },
    orderBy: { createdAt: "asc" },
  });
}

function applyMembershipToToken(
  token: JWT,
  membership: Awaited<ReturnType<typeof membershipForUser>>,
) {
  token.organizationId = membership?.organizationId ?? null;
  token.organizationName = membership?.organization.name ?? null;
  token.role = membership && isRole(membership.role) ? membership.role : null;
  token.membershipCheckedAt = Date.now();
}

function membershipJwtIsFresh(token: JWT) {
  const checkedAt = token.membershipCheckedAt;
  return typeof checkedAt === "number" && Date.now() - checkedAt < MEMBERSHIP_JWT_TTL_MS;
}

export const { handlers, auth, signIn, signOut, unstable_update } = NextAuth({
  ...authConfig,
  trustHost: true,
  providers: [
    Credentials({
      name: "Email",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      async authorize(raw) {
        const parsed = credentialsSchema.safeParse(raw);
        if (!parsed.success) {
          return null;
        }

        const email = parsed.data.email.toLowerCase();
        let headerList: Headers | null = null;
        try {
          headerList = await headers();
        } catch {
          headerList = null;
        }

        const throttled = await checkSignInRateLimit({ email, headers: headerList });
        if (!throttled.ok) {
          return null;
        }

        const user = await db.user.findUnique({ where: { email } });
        if (!user) {
          await recordSignInFailure({ email, headers: headerList });
          return null;
        }

        if (user.accountStatus === "SUSPENDED" || user.accountStatus === "DELETION_SCHEDULED") {
          return null;
        }

        const valid = await compare(parsed.data.password, user.passwordHash);
        if (!valid) {
          await recordSignInFailure({ email, headers: headerList });
          return null;
        }

        await clearSignInIdentity(email);
        return { id: user.id, email: user.email, name: user.name };
      },
    }),
  ],
  callbacks: {
    ...authConfig.callbacks,
    async jwt({ token, user, trigger, session }) {
      if (user) {
        token.userId = user.id;
        token.email = user.email;
        token.name = user.name;
        applyMembershipToToken(token, await membershipForUser(user.id));
        return token;
      }

      if (trigger === "update" && session && typeof session === "object") {
        const nextOrgId =
          "organizationId" in session && typeof session.organizationId === "string"
            ? session.organizationId
            : null;

        if (nextOrgId && token.userId) {
          const membership = await db.membership.findFirst({
            where: {
              userId: token.userId,
              organizationId: nextOrgId,
              status: "ACTIVE",
            },
            include: { organization: true },
          });

          if (membership && isRole(membership.role)) {
            applyMembershipToToken(token, membership);
            return token;
          }
        }
      }

      // Avoid a DB round trip on every auth()/RSC navigation. Mutating APIs still
      // resolve live membership; this only caches JWT workspace hints.
      if (token.userId && !membershipJwtIsFresh(token)) {
        applyMembershipToToken(token, await membershipForUser(String(token.userId)));
      }

      return token;
    },
    async session({ session, token }) {
      session.user.id = String(token.userId ?? "");
      if (typeof token.email === "string") {
        session.user.email = token.email;
      }
      if (typeof token.name === "string") {
        session.user.name = token.name;
      }
      session.organizationId =
        typeof token.organizationId === "string" ? token.organizationId : null;
      session.organizationName =
        typeof token.organizationName === "string" ? token.organizationName : null;
      const roleValue = typeof token.role === "string" ? token.role : null;
      session.role = isRole(roleValue) ? roleValue : null;
      return session;
    },
  },
});
