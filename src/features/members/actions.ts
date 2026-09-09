"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { unstable_update } from "@/lib/auth";
import { db } from "@/lib/db";
import {
  handleAcceptInvitation,
  handleCancelInvitation,
  handleChangeMemberRole,
  handleCreateInvitation,
  handleResendInvitation,
  handleRevokeMember,
} from "@/features/members/access";
import { requireOrganization, requireUser } from "@/server/session";

export type MemberFormState = {
  error?: string;
  message?: string;
};

export async function inviteMemberAction(
  _prev: MemberFormState,
  formData: FormData,
): Promise<MemberFormState> {
  const context = await requireOrganization();
  const headerList = await headers();
  const result = await handleCreateInvitation(
    db,
    {
      userId: context.userId,
      userEmail: context.userEmail,
      organizationId: context.organizationId,
      organizationName: context.organizationName,
    },
    {
      email: String(formData.get("email") ?? ""),
      role: String(formData.get("role") ?? ""),
    },
    headerList,
  );
  if (result.status >= 400) {
    return { error: "error" in result.body ? result.body.error : "Unable to send invitation." };
  }
  revalidatePath("/settings/team");
  return { message: "message" in result.body ? String(result.body.message) : "Invitation sent." };
}

export async function resendInvitationAction(invitationId: string): Promise<MemberFormState> {
  const context = await requireOrganization();
  const headerList = await headers();
  const result = await handleResendInvitation(
    db,
    {
      userId: context.userId,
      userEmail: context.userEmail,
      organizationId: context.organizationId,
      organizationName: context.organizationName,
    },
    invitationId,
    headerList,
  );
  if (result.status >= 400) {
    return { error: "error" in result.body ? result.body.error : "Unable to resend invitation." };
  }
  revalidatePath("/settings/team");
  return { message: "message" in result.body ? String(result.body.message) : "Invitation resent." };
}

export async function cancelInvitationAction(invitationId: string): Promise<MemberFormState> {
  const context = await requireOrganization();
  const headerList = await headers();
  const result = await handleCancelInvitation(
    db,
    {
      userId: context.userId,
      userEmail: context.userEmail,
      organizationId: context.organizationId,
      organizationName: context.organizationName,
    },
    invitationId,
    headerList,
  );
  if (result.status >= 400) {
    return { error: "error" in result.body ? result.body.error : "Unable to cancel invitation." };
  }
  revalidatePath("/settings/team");
  return { message: "Invitation cancelled." };
}

export async function changeMemberRoleAction(
  membershipId: string,
  role: string,
): Promise<MemberFormState> {
  const context = await requireOrganization();
  const headerList = await headers();
  const result = await handleChangeMemberRole(
    db,
    {
      userId: context.userId,
      userEmail: context.userEmail,
      organizationId: context.organizationId,
      organizationName: context.organizationName,
    },
    membershipId,
    { role },
    headerList,
  );
  if (result.status >= 400) {
    return { error: "error" in result.body ? result.body.error : "Unable to change role." };
  }
  revalidatePath("/settings/team");
  return { message: "Role updated." };
}

export async function revokeMemberAction(membershipId: string): Promise<MemberFormState> {
  const context = await requireOrganization();
  const headerList = await headers();
  const result = await handleRevokeMember(
    db,
    {
      userId: context.userId,
      userEmail: context.userEmail,
      organizationId: context.organizationId,
      organizationName: context.organizationName,
    },
    membershipId,
    headerList,
  );
  if (result.status >= 400) {
    return { error: "error" in result.body ? result.body.error : "Unable to remove member." };
  }
  revalidatePath("/settings/team");
  return { message: "Member removed." };
}

export async function acceptInvitationAction(token: string): Promise<MemberFormState> {
  const session = await requireUser();
  const headerList = await headers();
  const result = await handleAcceptInvitation(
    db,
    {
      userId: session.user.id,
      userEmail: session.user.email,
      userName: session.user.name,
    },
    token,
    headerList,
  );
  if (result.status >= 400) {
    return { error: "error" in result.body ? result.body.error : "Unable to accept invitation." };
  }

  const organizationId =
    "organizationId" in result.body && typeof result.body.organizationId === "string"
      ? result.body.organizationId
      : null;
  if (organizationId) {
    try {
      await unstable_update({ organizationId });
    } catch {
      // Live membership resolution still works without JWT refresh.
    }
  }

  revalidatePath("/settings/team");
  redirect("/settings/team");
}
