import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import type { PrismaClient } from "@prisma/client";
import { db } from "@/lib/db";
import { clientIpFromHeaders } from "@/server/rate-limit";
import { UnauthorizedError } from "@/server/errors";
import {
  ADMIN_ABSOLUTE_TIMEOUT_MS,
  ADMIN_IDLE_TIMEOUT_MS,
  ADMIN_STEP_UP_WINDOW_MS,
  adminSessionCookieName,
} from "@/server/admin/constants";
import { hashToken, newSessionToken } from "@/server/admin/crypto";
import { isIpAllowed, parseAllowedIps } from "@/server/admin/host";

export type PlatformAdminContext = {
  adminId: string;
  email: string;
  sessionId: string;
  stepUpVerifiedAt: Date | null;
};

function sessionSecret(): string {
  const secret = process.env.ADMIN_SESSION_SECRET?.trim();
  if (!secret || secret.length < 32) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("ADMIN_SESSION_SECRET must be at least 32 characters in production.");
    }
    return "vellum-admin-dev-session-secret-min-32";
  }
  return secret;
}

/** Bind cookie value to server secret so stolen DB hashes alone are insufficient. */
export function sealSessionToken(rawToken: string): string {
  return hashToken(`${sessionSecret()}:${rawToken}`);
}

export async function createAdminSession(
  client: PrismaClient,
  input: { adminId: string; ip?: string | null; userAgent?: string | null; stepUp?: boolean },
): Promise<{ rawToken: string; sessionId: string }> {
  const rawToken = newSessionToken();
  const tokenHash = sealSessionToken(rawToken);
  const now = new Date();
  const session = await client.platformAdminSession.create({
    data: {
      adminId: input.adminId,
      tokenHash,
      lastSeenAt: now,
      absoluteExpiresAt: new Date(now.getTime() + ADMIN_ABSOLUTE_TIMEOUT_MS),
      stepUpVerifiedAt: input.stepUp ? now : null,
      ip: input.ip ?? null,
      userAgent: input.userAgent ?? null,
    },
  });
  return { rawToken, sessionId: session.id };
}

export async function setAdminSessionCookie(rawToken: string) {
  const jar = await cookies();
  jar.set(adminSessionCookieName(), rawToken, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/",
    maxAge: Math.floor(ADMIN_ABSOLUTE_TIMEOUT_MS / 1000),
  });
}

export async function clearAdminSessionCookie() {
  const jar = await cookies();
  jar.set(adminSessionCookieName(), "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/",
    maxAge: 0,
  });
}

export async function revokeAdminSessionByToken(client: PrismaClient, rawToken: string | undefined) {
  if (!rawToken) return;
  const tokenHash = sealSessionToken(rawToken);
  await client.platformAdminSession.updateMany({
    where: { tokenHash, revokedAt: null },
    data: { revokedAt: new Date() },
  });
}

async function loadSession(
  client: PrismaClient,
  rawToken: string | undefined,
): Promise<PlatformAdminContext | null> {
  if (!rawToken) return null;
  const tokenHash = sealSessionToken(rawToken);
  const session = await client.platformAdminSession.findUnique({
    where: { tokenHash },
    include: { admin: { select: { id: true, email: true, lockedUntil: true } } },
  });
  if (!session || session.revokedAt) return null;

  const now = Date.now();
  if (session.absoluteExpiresAt.getTime() <= now) {
    await client.platformAdminSession.update({
      where: { id: session.id },
      data: { revokedAt: new Date() },
    });
    return null;
  }
  if (session.lastSeenAt.getTime() + ADMIN_IDLE_TIMEOUT_MS <= now) {
    await client.platformAdminSession.update({
      where: { id: session.id },
      data: { revokedAt: new Date() },
    });
    return null;
  }
  if (session.admin.lockedUntil && session.admin.lockedUntil.getTime() > now) {
    return null;
  }

  await client.platformAdminSession.update({
    where: { id: session.id },
    data: { lastSeenAt: new Date() },
  });

  return {
    adminId: session.admin.id,
    email: session.admin.email,
    sessionId: session.id,
    stepUpVerifiedAt: session.stepUpVerifiedAt,
  };
}

export async function getPlatformAdmin(
  client: PrismaClient = db,
): Promise<PlatformAdminContext | null> {
  const jar = await cookies();
  const raw = jar.get(adminSessionCookieName())?.value;
  return loadSession(client, raw);
}

export async function requirePlatformAdmin(
  client: PrismaClient = db,
): Promise<PlatformAdminContext> {
  const headerList = await headers();
  const ip = clientIpFromHeaders(headerList);
  if (!isIpAllowed(ip, parseAllowedIps())) {
    throw new UnauthorizedError();
  }

  const context = await getPlatformAdmin(client);
  if (!context) {
    throw new UnauthorizedError();
  }
  return context;
}

/** Page helper — redirect to sign-in instead of throwing. */
export async function requirePlatformAdminPage(
  client: PrismaClient = db,
): Promise<PlatformAdminContext> {
  try {
    return await requirePlatformAdmin(client);
  } catch {
    redirect("/admin/sign-in");
  }
}

export function hasFreshStepUp(context: PlatformAdminContext, now = Date.now()): boolean {
  if (!context.stepUpVerifiedAt) return false;
  return context.stepUpVerifiedAt.getTime() + ADMIN_STEP_UP_WINDOW_MS > now;
}

export async function markStepUpVerified(client: PrismaClient, sessionId: string) {
  await client.platformAdminSession.update({
    where: { id: sessionId },
    data: { stepUpVerifiedAt: new Date() },
  });
}
