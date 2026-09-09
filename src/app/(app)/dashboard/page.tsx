import type { Metadata } from "next";
import { DashboardLiveRefresh } from "@/features/dashboard/components/dashboard-live-refresh";
import { DashboardView } from "@/features/dashboard/components/dashboard-view";
import { getDashboardSnapshot } from "@/features/dashboard/service";
import { db } from "@/lib/db";
import { requireOrganization } from "@/server/session";

export const metadata: Metadata = { title: "Dashboard" };
export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const context = await requireOrganization();
  const snapshot = await getDashboardSnapshot(db, {
    organizationId: context.organizationId,
    role: context.role,
  });

  return (
    <>
      <DashboardLiveRefresh />
      <DashboardView snapshot={snapshot} />
    </>
  );
}
