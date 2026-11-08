"use client";

import { useActionState, useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { useToast } from "@/components/ui/toast";
import {
  cancelInvitationAction,
  changeMemberRoleAction,
  inviteMemberAction,
  resendInvitationAction,
  revokeMemberAction,
  type MemberFormState,
} from "@/features/members/actions";
import type { Role } from "@/lib/permissions";

const initial: MemberFormState = {};

export function InviteMemberForm() {
  const router = useRouter();
  const [state, action, pending] = useActionState(inviteMemberAction, initial);

  useEffect(() => {
    if (state.message || state.error) {
      router.refresh();
    }
  }, [state.message, state.error, router]);

  return (
    <form action={action} className="grid gap-3 md:grid-cols-[1fr_10rem_auto] md:items-end">
      {state.error ? (
        <div className="md:col-span-3">
          <Alert tone="danger" title={state.error} />
        </div>
      ) : null}
      {state.message ? (
        <div className="md:col-span-3">
          <Alert tone="success" title={state.message} />
        </div>
      ) : null}
      <Field id="email" label="Email">
        <Input id="email" name="email" type="email" required maxLength={254} autoComplete="email" />
      </Field>
      <Field id="role" label="Role">
        <Select id="role" name="role" defaultValue="MEMBER" required>
          <option value="ADMIN">Admin</option>
          <option value="MEMBER">Member</option>
          <option value="VIEWER">Viewer</option>
        </Select>
      </Field>
      <Button type="submit" pending={pending}>
        Invite member
      </Button>
    </form>
  );
}

export function MemberRoleControls({
  membershipId,
  currentRole,
  actorRole,
  memberName,
}: {
  membershipId: string;
  currentRole: Role;
  actorRole: Role;
  memberName: string;
}) {
  const confirm = useConfirm();
  const pushToast = useToast();
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const locked = actorRole !== "OWNER" && currentRole === "OWNER";
  const options: Role[] =
    actorRole === "OWNER"
      ? ["OWNER", "ADMIN", "MEMBER", "VIEWER"]
      : locked
        ? ["OWNER"]
        : ["ADMIN", "MEMBER", "VIEWER"];

  return (
    <div className="flex flex-wrap items-center gap-2">
      <label className="sr-only" htmlFor={`role-${membershipId}`}>
        Role for {memberName}
      </label>
      <Select
        id={`role-${membershipId}`}
        name="role"
        defaultValue={currentRole}
        disabled={pending || locked}
        className="w-auto"
        onChange={(event) => {
          const role = event.target.value;
          if (role === currentRole) return;
          const select = event.target;
          void (async () => {
            const ok = await confirm({
              title: `Change ${memberName}'s role?`,
              description: `Their role will become ${role.toLowerCase()}. Access updates immediately.`,
              confirmLabel: "Change role",
            });
            if (!ok) {
              select.value = currentRole;
              return;
            }
            startTransition(async () => {
              const result = await changeMemberRoleAction(membershipId, role);
              if (result.error) {
                setError(result.error);
                select.value = currentRole;
                pushToast({ title: result.error, tone: "danger" });
              } else {
                setError(null);
                pushToast({ title: "Role updated", tone: "success" });
                router.refresh();
              }
            });
          })();
        }}
      >
        {options.map((role) => (
          <option key={role} value={role}>
            {role.charAt(0) + role.slice(1).toLowerCase()}
          </option>
        ))}
      </Select>
      {error ? <span className="text-sm text-danger">{error}</span> : null}
    </div>
  );
}

export function RevokeMemberButton({
  membershipId,
  memberName,
}: {
  membershipId: string;
  memberName: string;
}) {
  const confirm = useConfirm();
  const pushToast = useToast();
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  return (
    <Button
      type="button"
      variant="danger"
      size="sm"
      pending={pending}
      onClick={() => {
        void (async () => {
          const ok = await confirm({
            title: `Remove ${memberName}?`,
            description: `${memberName} will immediately lose access to this organization.`,
            confirmLabel: "Remove member",
            tone: "danger",
          });
          if (!ok) return;
          startTransition(async () => {
            const result = await revokeMemberAction(membershipId);
            pushToast({
              title: result.error ?? "Member removed",
              tone: result.error ? "danger" : "success",
            });
            if (!result.error) router.refresh();
          });
        })();
      }}
    >
      Remove
    </Button>
  );
}

export function InvitationActions({ invitationId, email }: { invitationId: string; email: string }) {
  const confirm = useConfirm();
  const pushToast = useToast();
  const router = useRouter();
  const [resendPending, startResend] = useTransition();
  const [cancelPending, startCancel] = useTransition();

  return (
    <div className="flex flex-wrap gap-2">
      <Button
        type="button"
        variant="secondary"
        size="sm"
        pending={resendPending}
        disabled={cancelPending || resendPending}
        onClick={() => {
          startResend(async () => {
            const result = await resendInvitationAction(invitationId);
            pushToast({
              title: result.error ?? result.message ?? "Invitation resent",
              tone: result.error ? "danger" : "success",
            });
            router.refresh();
          });
        }}
      >
        Resend
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        pending={cancelPending}
        disabled={cancelPending || resendPending}
        onClick={() => {
          void (async () => {
            const ok = await confirm({
              title: "Cancel invitation?",
              description: `The invite to ${email} will stop working.`,
              confirmLabel: "Cancel invitation",
              cancelLabel: "Keep invitation",
              tone: "danger",
            });
            if (!ok) return;
            startCancel(async () => {
              const result = await cancelInvitationAction(invitationId);
              pushToast({
                title: result.error ?? result.message ?? "Invitation cancelled",
                tone: result.error ? "danger" : "success",
              });
              if (!result.error) router.refresh();
            });
          })();
        }}
      >
        Cancel invite
      </Button>
    </div>
  );
}
