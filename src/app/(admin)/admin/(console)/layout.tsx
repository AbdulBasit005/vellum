import { AdminNav } from "@/features/admin/components/admin-nav";
import { db } from "@/lib/db";
import { requirePlatformAdminPage } from "@/server/admin/session";

export const dynamic = "force-dynamic";

export default async function AdminConsoleLayout({ children }: { children: React.ReactNode }) {
  const admin = await requirePlatformAdminPage(db);

  return (
    <div className="min-h-dvh">
      <AdminNav email={admin.email} />
      <main className="mx-auto max-w-6xl px-4 py-8">{children}</main>
    </div>
  );
}
