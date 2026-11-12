import type { PrismaClient } from "@prisma/client";
import { UnauthorizedError } from "@/server/errors";
import { requirePlatformAdmin } from "@/server/admin/session";

export async function handleAdminSession(client: PrismaClient) {
  try {
    const context = await requirePlatformAdmin(client);
    return Response.json({
      adminId: context.adminId,
      email: context.email,
      sessionId: context.sessionId,
    });
  } catch (error) {
    if (error instanceof UnauthorizedError) {
      return Response.json({ error: "Unauthorized" }, { status: 401 });
    }
    return Response.json({ error: "Unable to verify session." }, { status: 500 });
  }
}
