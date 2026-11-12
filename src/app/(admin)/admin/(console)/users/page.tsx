import type { Metadata } from "next";
import {
  assignSubscriptionAction,
  setOrgAccessAction,
  setUserStatusAction,
} from "@/features/admin/actions";
import { AdminFormButton } from "@/features/admin/components/admin-form-button";
import { AdminStepUpForm } from "@/features/admin/components/step-up-form";
import { ensureDefaultPlans } from "@/features/admin/billing/seed-plans";
import { db } from "@/lib/db";
import { hasFreshStepUp, requirePlatformAdminPage } from "@/server/admin/session";

export const metadata: Metadata = { title: "Users" };

export default async function AdminUsersPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const admin = await requirePlatformAdminPage(db);
  await ensureDefaultPlans(db);
  const { q } = await searchParams;
  const query = q?.trim() ?? "";
  const stepUpFresh = hasFreshStepUp(admin);

  const [users, organizations, plans] = await Promise.all([
    db.user.findMany({
      where: query
        ? {
            OR: [
              { email: { contains: query, mode: "insensitive" } },
              { name: { contains: query, mode: "insensitive" } },
            ],
          }
        : undefined,
      orderBy: { createdAt: "desc" },
      take: 50,
      select: {
        id: true,
        email: true,
        name: true,
        accountStatus: true,
        lastActiveAt: true,
        memberships: {
          where: { status: "ACTIVE" },
          select: {
            role: true,
            organization: {
              select: {
                id: true,
                name: true,
                accessStatus: true,
                subscription: {
                  select: { status: true, plan: { select: { key: true, name: true } } },
                },
              },
            },
          },
        },
      },
    }),
    db.organization.findMany({
      orderBy: { createdAt: "desc" },
      take: 50,
      select: {
        id: true,
        name: true,
        slug: true,
        accessStatus: true,
        subscription: { select: { status: true, plan: { select: { key: true } } } },
      },
    }),
    db.plan.findMany({ where: { active: true }, orderBy: { sortOrder: "asc" } }),
  ]);

  return (
    <div className="grid gap-8">
      <div>
        <h1 className="font-serif text-2xl tracking-tight">Users & organizations</h1>
        <p className="mt-1 text-sm text-ink-muted">
          Live membership and billing controls. Destructive status changes need a fresh step-up session.
          {stepUpFresh ? " Step-up is active." : " Step-up expired — verify below before suspend actions."}
        </p>
        <form className="mt-4 flex gap-2" method="get">
          <input
            name="q"
            defaultValue={query}
            placeholder="Search users"
            className="h-10 w-full max-w-sm rounded-[var(--radius-md)] border border-line bg-paper px-3 text-sm"
          />
          <button type="submit" className="h-10 rounded border border-line px-3 text-sm">
            Search
          </button>
        </form>
      </div>

      {!stepUpFresh ? <AdminStepUpForm /> : null}

      <section className="grid gap-3">
        <h2 className="text-sm font-medium">Organizations</h2>
        <div className="overflow-x-auto rounded-[var(--radius-md)] border border-line">
          <table className="min-w-full text-left text-sm">
            <thead className="bg-paper-sunken text-ink-muted">
              <tr>
                <th className="px-3 py-2 font-medium">Name</th>
                <th className="px-3 py-2 font-medium">Access</th>
                <th className="px-3 py-2 font-medium">Plan</th>
                <th className="px-3 py-2 font-medium">Assign</th>
                <th className="px-3 py-2 font-medium">Restrict</th>
              </tr>
            </thead>
            <tbody>
              {organizations.map((org) => (
                <tr key={org.id} className="border-t border-line align-top">
                  <td className="px-3 py-3">
                    <div className="font-medium">{org.name}</div>
                    <div className="text-xs text-ink-faint">{org.slug}</div>
                  </td>
                  <td className="px-3 py-3">{org.accessStatus}</td>
                  <td className="px-3 py-3">
                    {org.subscription
                      ? `${org.subscription.plan.key} · ${org.subscription.status}`
                      : "free (default)"}
                  </td>
                  <td className="px-3 py-3">
                    <form action={assignSubscriptionAction} className="grid max-w-xs gap-2">
                      <input type="hidden" name="organizationId" value={org.id} />
                      <select name="planKey" className="h-9 rounded border border-line bg-paper px-2 text-xs" defaultValue="pro">
                        {plans.map((plan) => (
                          <option key={plan.id} value={plan.key}>
                            {plan.name}
                          </option>
                        ))}
                      </select>
                      <select name="interval" className="h-9 rounded border border-line bg-paper px-2 text-xs" defaultValue="MONTHLY">
                        <option value="MONTHLY">Monthly</option>
                        <option value="QUARTERLY">Quarterly</option>
                        <option value="YEARLY">Yearly</option>
                      </select>
                      <input
                        name="reason"
                        required
                        minLength={3}
                        placeholder="Reason"
                        className="h-9 rounded border border-line bg-paper px-2 text-xs"
                      />
                      <AdminFormButton>Assign plan</AdminFormButton>
                    </form>
                  </td>
                  <td className="px-3 py-3">
                    <form action={setOrgAccessAction} className="grid max-w-xs gap-2">
                      <input type="hidden" name="organizationId" value={org.id} />
                      <select name="accessStatus" className="h-9 rounded border border-line bg-paper px-2 text-xs" defaultValue={org.accessStatus}>
                        <option value="FULL">FULL</option>
                        <option value="RESTRICTED">RESTRICTED</option>
                        <option value="SUSPENDED">SUSPENDED</option>
                      </select>
                      <input
                        name="reason"
                        required
                        minLength={3}
                        placeholder="Reason"
                        className="h-9 rounded border border-line bg-paper px-2 text-xs"
                      />
                      <AdminFormButton>Update access</AdminFormButton>
                    </form>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="grid gap-3">
        <h2 className="text-sm font-medium">Users</h2>
        <div className="overflow-x-auto rounded-[var(--radius-md)] border border-line">
          <table className="min-w-full text-left text-sm">
            <thead className="bg-paper-sunken text-ink-muted">
              <tr>
                <th className="px-3 py-2 font-medium">User</th>
                <th className="px-3 py-2 font-medium">Status</th>
                <th className="px-3 py-2 font-medium">Orgs</th>
                <th className="px-3 py-2 font-medium">Controls</th>
              </tr>
            </thead>
            <tbody>
              {users.map((user) => (
                <tr key={user.id} className="border-t border-line align-top">
                  <td className="px-3 py-3">
                    <div className="font-medium">{user.name}</div>
                    <div className="text-xs text-ink-faint">{user.email}</div>
                  </td>
                  <td className="px-3 py-3">{user.accountStatus}</td>
                  <td className="px-3 py-3 text-xs text-ink-muted">
                    {user.memberships
                      .map((m) => `${m.organization.name} (${m.role})`)
                      .join(", ") || "—"}
                  </td>
                  <td className="px-3 py-3">
                    <form action={setUserStatusAction} className="grid max-w-xs gap-2">
                      <input type="hidden" name="userId" value={user.id} />
                      <select name="accountStatus" className="h-9 rounded border border-line bg-paper px-2 text-xs" defaultValue={user.accountStatus}>
                        <option value="ACTIVE">ACTIVE</option>
                        <option value="SUSPENDED">SUSPENDED</option>
                        <option value="DELETION_SCHEDULED">DELETION_SCHEDULED</option>
                      </select>
                      <input
                        name="reason"
                        required
                        minLength={3}
                        placeholder="Reason"
                        className="h-9 rounded border border-line bg-paper px-2 text-xs"
                      />
                      <AdminFormButton>Update user</AdminFormButton>
                    </form>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
