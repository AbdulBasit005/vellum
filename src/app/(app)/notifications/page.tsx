import type { Metadata } from "next";
import { EmptyState } from "@/components/ui/empty-state";
import { Button } from "@/components/ui/button";
import { markAllNotificationsReadAction } from "@/features/notifications/actions";
import { NotificationListItem } from "@/features/notifications/components/notification-list-item";
import { listNotificationsForUser } from "@/features/notifications/service";
import { db } from "@/lib/db";
import { formatDateTimeUtc } from "@/lib/format";
import { requireOrganization } from "@/server/session";

export const metadata: Metadata = { title: "Notifications" };

export default async function NotificationsPage() {
  const context = await requireOrganization();
  const items = await listNotificationsForUser(db, {
    organizationId: context.organizationId,
    userId: context.userId,
  });
  const unread = items.filter((item) => !item.readAt).length;

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-ink-muted">
          Delivery notices for this workspace. Activity remains the record of what happened.
        </p>
        {unread > 0 ? (
          <form action={markAllNotificationsReadAction}>
            <Button type="submit" variant="secondary">
              Mark all as read
            </Button>
          </form>
        ) : null}
      </div>

      {items.length === 0 ? (
        <EmptyState
          title="No notifications yet"
          description="Notices appear here when contracts, invoices, and payments change. Email is sent separately and never blocks those records."
        />
      ) : (
        <ol className="divide-y divide-line border border-line bg-paper-raised">
          {items.map((item) => (
            <li key={item.id}>
              <NotificationListItem id={item.id} href={item.href}>
                <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                  <p className="min-w-0 font-medium">
                    {item.title}
                    {!item.readAt ? <span className="ml-2 text-xs text-seal">Unread</span> : null}
                  </p>
                  <time
                    className="shrink-0 text-xs tabular text-ink-muted"
                    dateTime={item.createdAt.toISOString()}
                  >
                    {formatDateTimeUtc(item.createdAt)}
                  </time>
                </div>
                <p className="mt-1 text-sm text-ink-muted">{item.body}</p>
              </NotificationListItem>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
