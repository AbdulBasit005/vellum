import type { ReactNode } from "react";
import { Sidebar } from "@/components/shell/sidebar";
import { Header } from "@/components/shell/header";

type AppShellProps = {
  organizationName: string;
  userName: string;
  userEmail: string;
  role: string;
  notifications: ReactNode;
  children: ReactNode;
};

export function AppShell({
  organizationName,
  userName,
  userEmail,
  role,
  notifications,
  children,
}: AppShellProps) {
  return (
    <div className="flex min-h-dvh flex-col md:flex-row">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:left-3 focus:top-3 focus:z-40 focus:bg-paper-raised focus:px-3 focus:py-2"
      >
        Skip to content
      </a>
      <Sidebar organizationName={organizationName} role={role} />
      <div className="flex min-w-0 flex-1 flex-col">
        <Header
          userName={userName}
          userEmail={userEmail}
          organizationName={organizationName}
          role={role}
          notifications={notifications}
        />
        <main id="main" className="flex-1 px-4 py-5 md:px-6">
          {children}
        </main>
      </div>
    </div>
  );
}
