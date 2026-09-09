import type { Role } from "@/lib/permissions";

declare module "next-auth" {
  interface Session {
    user: {
      id: string;
      email: string;
      name: string;
    };
    organizationId: string | null;
    organizationName: string | null;
    role: Role | null;
  }

  interface User {
    id: string;
    email: string;
    name: string;
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    userId: string;
    organizationId?: string | null;
    organizationName?: string | null;
    role?: Role | null;
    /** Epoch ms of last membership DB refresh in the JWT callback. */
    membershipCheckedAt?: number;
  }
}
