import type { PrismaClient } from "@prisma/client";

/**
 * Record coarse geo from platform headers only. Never stores raw IP on UserGeoSeen.
 */
export async function recordUserGeoSeen(
  client: PrismaClient,
  userId: string,
  headers: Headers,
) {
  const country =
    headers.get("x-vercel-ip-country") ||
    headers.get("cf-ipcountry") ||
    headers.get("x-country-code");
  if (!country || country.length > 8) return;

  const region = headers.get("x-vercel-ip-country-region") || headers.get("x-region-code");
  const city = headers.get("x-vercel-ip-city") || headers.get("x-city");

  const existing = await client.userGeoSeen.findFirst({
    where: {
      userId,
      country,
      region: region || null,
      city: city || null,
    },
  });

  if (existing) {
    await client.userGeoSeen.update({
      where: { id: existing.id },
      data: { lastSeenAt: new Date(), seenCount: { increment: 1 } },
    });
    return;
  }

  await client.userGeoSeen.create({
    data: {
      userId,
      country,
      region: region || null,
      city: city || null,
    },
  });
}

const LAST_ACTIVE_THROTTLE_MS = 10 * 60 * 1000;

export async function touchUserLastActive(client: PrismaClient, userId: string) {
  const user = await client.user.findUnique({
    where: { id: userId },
    select: { lastActiveAt: true },
  });
  if (!user) return;
  if (user.lastActiveAt && Date.now() - user.lastActiveAt.getTime() < LAST_ACTIVE_THROTTLE_MS) {
    return;
  }
  await client.user.update({
    where: { id: userId },
    data: { lastActiveAt: new Date() },
  });
}
