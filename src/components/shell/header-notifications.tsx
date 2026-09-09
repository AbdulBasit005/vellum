import { listNotificationsForUser, toPublicNotification } from "@/features/notifications/service";
import { NotificationsMenu } from "@/components/shell/notifications-menu";
import { db } from "@/lib/db";

export async function HeaderNotifications({
  organizationId,
  userId,
}: {
  organizationId: string;
  userId: string;
}) {
  const notifications = await listNotificationsForUser(db, {
    organizationId,
    userId,
    take: 20,
  });

  return <NotificationsMenu items={notifications.map(toPublicNotification)} />;
}
