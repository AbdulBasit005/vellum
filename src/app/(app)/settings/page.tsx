import type { Metadata } from "next";
import Link from "next/link";
import { DomainEmptyPage } from "@/features/workspace/domain-empty-page";
import { requireOrganization } from "@/server/session";
import { Badge } from "@/components/ui/badge";
import { canManageMembers } from "@/features/members/rules";
import { hasPermission } from "@/lib/permissions";

export const metadata: Metadata = { title: "Settings" };

export default async function SettingsPage() {
  const context = await requireOrganization();
  const canManage = canManageMembers(context.role);
  const canOrg = hasPermission(context.role, "org:manage");

  return (
    <div className="grid gap-4">
      <header>
        <h1 className="font-serif text-2xl">Settings</h1>
        <p className="mt-1 text-sm text-ink-muted">Organization, branding, and team access.</p>
      </header>

      <nav className="flex flex-wrap gap-2 text-sm" aria-label="Settings sections">
        {canOrg ? (
          <>
            <Link href="/settings/organization" className="border border-line px-3 py-2 hover:bg-paper-sunken">
              Organization
            </Link>
            <Link href="/settings/branding" className="border border-line px-3 py-2 hover:bg-paper-sunken">
              Branding
            </Link>
          </>
        ) : null}
        <Link href="/settings/team" className="border border-line px-3 py-2 hover:bg-paper-sunken">
          Team
        </Link>
      </nav>

      <section className="border border-line bg-paper-raised px-4 py-4">
        <h2 className="font-serif text-xl">Organization</h2>
        <dl className="mt-3 grid gap-2 text-sm">
          <div className="flex gap-3">
            <dt className="w-28 text-ink-muted">Name</dt>
            <dd>{context.organizationName}</dd>
          </div>
          <div className="flex gap-3">
            <dt className="w-28 text-ink-muted">Your role</dt>
            <dd>
              <Badge tone="seal">{context.role.toLowerCase()}</Badge>
            </dd>
          </div>
        </dl>
        {canOrg ? (
          <Link href="/settings/organization" className="mt-3 inline-flex text-sm font-medium text-seal hover:underline">
            Edit organization settings
          </Link>
        ) : null}
      </section>

      <section className="border border-line bg-paper-raised px-4 py-4">
        <h2 className="font-serif text-xl">Team</h2>
        <p className="mt-2 max-w-xl text-sm text-ink-muted">
          View who has access to this workspace
          {canManage ? ", invite teammates, and manage roles." : "."}
        </p>
        <Link href="/settings/team" className="mt-3 inline-flex text-sm font-medium text-seal hover:underline">
          Open team settings
        </Link>
      </section>

      <DomainEmptyPage path="/settings" />
    </div>
  );
}
