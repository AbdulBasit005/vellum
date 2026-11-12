import type { Metadata } from "next";
import { db } from "@/lib/db";
import { requirePlatformAdminPage } from "@/server/admin/session";

export const metadata: Metadata = { title: "Audit" };

export default async function AdminAuditPage({
  searchParams,
}: {
  searchParams: Promise<{ action?: string; targetType?: string; q?: string }>;
}) {
  await requirePlatformAdminPage(db);
  const params = await searchParams;
  const logs = await db.adminAuditLog.findMany({
    where: {
      action: params.action?.trim() || undefined,
      targetType: params.targetType?.trim() || undefined,
      OR: params.q?.trim()
        ? [
            { targetId: { contains: params.q.trim() } },
            { reason: { contains: params.q.trim(), mode: "insensitive" } },
          ]
        : undefined,
    },
    include: { actor: { select: { email: true } } },
    orderBy: { occurredAt: "desc" },
    take: 100,
  });

  return (
    <div className="grid gap-6">
      <div>
        <h1 className="font-serif text-2xl tracking-tight">Admin audit</h1>
        <p className="mt-1 text-sm text-ink-muted">Append-only platform audit. Filters are read-only.</p>
        <form method="get" className="mt-4 flex flex-wrap gap-2">
          <input
            name="action"
            defaultValue={params.action ?? ""}
            placeholder="Action"
            className="h-10 rounded border border-line bg-paper px-3 text-sm"
          />
          <input
            name="targetType"
            defaultValue={params.targetType ?? ""}
            placeholder="Target type"
            className="h-10 rounded border border-line bg-paper px-3 text-sm"
          />
          <input
            name="q"
            defaultValue={params.q ?? ""}
            placeholder="Target / reason"
            className="h-10 rounded border border-line bg-paper px-3 text-sm"
          />
          <button type="submit" className="h-10 rounded border border-line px-3 text-sm">
            Filter
          </button>
        </form>
      </div>

      <div className="overflow-x-auto rounded-[var(--radius-md)] border border-line">
        <table className="min-w-full text-left text-sm">
          <thead className="bg-paper-sunken text-ink-muted">
            <tr>
              <th className="px-3 py-2 font-medium">When</th>
              <th className="px-3 py-2 font-medium">Actor</th>
              <th className="px-3 py-2 font-medium">Action</th>
              <th className="px-3 py-2 font-medium">Target</th>
              <th className="px-3 py-2 font-medium">Reason</th>
            </tr>
          </thead>
          <tbody>
            {logs.map((log) => (
              <tr key={log.id} className="border-t border-line align-top">
                <td className="px-3 py-3 whitespace-nowrap">{log.occurredAt.toISOString()}</td>
                <td className="px-3 py-3">{log.actor?.email ?? "—"}</td>
                <td className="px-3 py-3">{log.action}</td>
                <td className="px-3 py-3">
                  {log.targetType} · {log.targetId}
                </td>
                <td className="px-3 py-3 text-ink-muted">{log.reason ?? "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
