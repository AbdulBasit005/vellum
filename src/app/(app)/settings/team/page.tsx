import type { Metadata } from "next";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { Table, THead, Th, Td } from "@/components/ui/table";
import {
  InvitationActions,
  InviteMemberForm,
  MemberRoleControls,
  RevokeMemberButton,
} from "@/features/members/components/team-controls";
import { canManageMembers } from "@/features/members/rules";
import { listMembers, listPendingInvitations } from "@/features/members/service";
import { db } from "@/lib/db";
import { formatDate } from "@/lib/format";
import { requireOrganization } from "@/server/session";
import { emailDeliversToInbox } from "@/server/email";

export const metadata: Metadata = { title: "Team" };

type SearchParams = Promise<{ q?: string; page?: string }>;

export default async function TeamSettingsPage({ searchParams }: { searchParams: SearchParams }) {
  const context = await requireOrganization();
  const params = await searchParams;
  const q = params.q?.trim() ?? "";
  const page = Math.max(1, Number(params.page) || 1);
  const canManage = canManageMembers(context.role);

  const [members, invitations] = await Promise.all([
    listMembers(db, { organizationId: context.organizationId, q, page }),
    canManage
      ? listPendingInvitations(db, { organizationId: context.organizationId })
      : Promise.resolve([]),
  ]);

  return (
    <div className="grid gap-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm text-ink-muted">
            <Link href="/settings" className="hover:text-ink">
              Settings
            </Link>
            <span aria-hidden="true"> / </span>
            Team
          </p>
          <h1 className="font-serif text-2xl">Team</h1>
          <p className="mt-1 max-w-2xl text-sm text-ink-muted">
            People with access to this organization. Everyone can see who is on the team; only owners
            and admins can invite, change roles, or remove members.
          </p>
        </div>
      </header>

      {canManage ? (
        <section className="border border-line bg-paper-raised px-4 py-4">
          <h2 className="text-sm font-medium">Invite member</h2>
          <p className="mt-1 text-sm text-ink-muted">
            {emailDeliversToInbox()
              ? "Invites expire in 7 days. We'll email the invitee. They must sign in with the same email address."
              : "Invites expire in 7 days. The invitee must sign in with the same email address. This environment logs invitation mail to the server instead of delivering it to inboxes."}
          </p>
          <div className="mt-3">
            <InviteMemberForm />
          </div>
        </section>
      ) : null}

      <section className="grid gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-medium">Members</h2>
          <form className="flex gap-2">
            <label className="sr-only" htmlFor="q">
              Search members
            </label>
            <input
              id="q"
              name="q"
              defaultValue={q}
              placeholder="Search name or email"
              className="h-9 w-56 border border-line bg-paper px-2 text-sm"
            />
            <button type="submit" className="h-9 border border-line px-3 text-sm hover:bg-paper-sunken">
              Search
            </button>
          </form>
        </div>

        {members.items.length === 0 ? (
          <EmptyState title="No members found" description="Try a different search." />
        ) : (
          <Table>
            <THead>
              <tr>
                <Th>Name</Th>
                <Th>Email</Th>
                <Th>Role</Th>
                <Th>Joined</Th>
                {canManage ? <Th>Actions</Th> : null}
              </tr>
            </THead>
            <tbody>
              {members.items.map((member) => (
                <tr key={member.membershipId} className="border-b border-line last:border-0">
                  <Td>
                    <div className="font-medium">{member.name}</div>
                    {member.userId === context.userId ? (
                      <span className="text-xs text-ink-muted">You</span>
                    ) : null}
                  </Td>
                  <Td>{member.email}</Td>
                  <Td>
                    {canManage ? (
                      <MemberRoleControls
                        membershipId={member.membershipId}
                        currentRole={member.role}
                        actorRole={context.role}
                        memberName={member.name}
                      />
                    ) : (
                      <Badge tone="seal">{member.role.toLowerCase()}</Badge>
                    )}
                  </Td>
                  <Td>{formatDate(member.createdAt)}</Td>
                  {canManage ? (
                    <Td>
                      {member.userId === context.userId && member.role === "OWNER" ? (
                        <span className="text-xs text-ink-muted">Owner</span>
                      ) : (
                        <RevokeMemberButton membershipId={member.membershipId} memberName={member.name} />
                      )}
                    </Td>
                  ) : null}
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </section>

      {canManage ? (
        <section className="grid gap-3">
          <h2 className="text-sm font-medium">Pending invitations</h2>
          {invitations.length === 0 ? (
            <EmptyState
              title="No pending invitations"
              description="Invited people appear here until they accept or the invite expires."
            />
          ) : (
            <Table>
              <THead>
                <tr>
                  <Th>Email</Th>
                  <Th>Role</Th>
                  <Th>Expires</Th>
                  <Th>Actions</Th>
                </tr>
              </THead>
              <tbody>
                {invitations.map((invite) => (
                  <tr key={invite.id} className="border-b border-line last:border-0">
                    <Td>{invite.email}</Td>
                    <Td>
                      <Badge tone="seal">{invite.role.toLowerCase()}</Badge>
                    </Td>
                    <Td>{formatDate(invite.expiresAt)}</Td>
                    <Td>
                      <InvitationActions invitationId={invite.id} email={invite.email} />
                    </Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )}
        </section>
      ) : null}
    </div>
  );
}
