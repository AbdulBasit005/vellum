import type { ReactNode } from "react";
import { CommandPaletteLazy } from "@/components/shell/command-palette-lazy";
import { PageTitle } from "@/components/shell/page-title";
import { UserMenu } from "@/components/shell/user-menu";

type HeaderProps = {
  userName: string;
  userEmail: string;
  organizationName: string;
  role: string;
  notifications: ReactNode;
};

export function Header({
  userName,
  userEmail,
  organizationName,
  role,
  notifications,
}: HeaderProps) {
  return (
    <header className="flex h-12 items-center justify-between gap-3 border-b border-line bg-paper-raised px-3 md:px-5">
      <PageTitle />
      <div className="flex items-center gap-1">
        <CommandPaletteLazy role={role} />
        {notifications}
        <UserMenu
          name={userName}
          email={userEmail}
          organizationName={organizationName}
          role={role}
        />
      </div>
    </header>
  );
}
