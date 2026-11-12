import { Suspense } from "react";
import { AccessStatusBanner } from "@/components/shell/access-status-banner";
import { AppShell } from "@/components/shell/app-shell";
import { HeaderNotifications } from "@/components/shell/header-notifications";
import { NotificationsMenu } from "@/components/shell/notifications-menu";
import { ConfirmProvider } from "@/components/ui/confirm-dialog";
import { ToastProvider } from "@/components/ui/toast";
import { requireOrganization } from "@/server/session";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const context = await requireOrganization();

  return (
    <ToastProvider>
      <ConfirmProvider>
        <AppShell
          organizationName={context.organizationName}
          userName={context.userName}
          userEmail={context.userEmail}
          role={context.role}
          notifications={
            <Suspense fallback={<NotificationsMenu items={[]} />}>
              <HeaderNotifications
                organizationId={context.organizationId}
                userId={context.userId}
              />
            </Suspense>
          }
        >
          <AccessStatusBanner accessStatus={context.accessStatus} />
          {children}
        </AppShell>
      </ConfirmProvider>
    </ToastProvider>
  );
}
