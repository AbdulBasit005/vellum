"use server";

import { revalidatePath } from "next/cache";
import { markNotificationsRead } from "@/features/notifications/service";
import { db } from "@/lib/db";
import { requireOrganization } from "@/server/session";

function revalidateNotifications() {
  revalidatePath("/notifications");
  revalidatePath("/", "layout");
}

export async function markNotificationReadAction(notificationId: string) {
  const context = await requireOrganization();
  await markNotificationsRead(db, {
    organizationId: context.organizationId,
    userId: context.userId,
    ids: [notificationId],
  });
  revalidateNotifications();
}

export async function markAllNotificationsReadAction() {
  const context = await requireOrganization();
  await markNotificationsRead(db, {
    organizationId: context.organizationId,
    userId: context.userId,
    all: true,
  });
  revalidateNotifications();
}
