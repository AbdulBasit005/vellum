import type { Prisma, PrismaClient } from "@prisma/client";
import {
  INVITE_EXPIRY_DAYS,
  MEMBERS_PAGE_SIZE,
  normalizeEmail,
  type ChangeMemberRoleInput,
  type InviteMemberInput,
} from "@/features/members/schema";
import { canAssignRole, canModifyMember, parseMembershipRole } from "@/features/members/rules";
import {
  createMembershipInviteToken,
  hashMembershipInviteToken,
  membershipInvitePath,
} from "@/features/members/token";
import { isRole, type Role } from "@/lib/permissions";
import { writeAuditLog } from "@/server/audit";
import { ConflictError, NotFoundError } from "@/server/errors";
import { forOrganization } from "@/server/tenant";

type DbClient = PrismaClient | Prisma.TransactionClient;

export type PublicMember = {
  membershipId: string;
  userId: string;
  name: string;
  email: string;
  role: Role;
  status: "ACTIVE";
  createdAt: Date;
};

export type PublicInvitation = {
  id: string;
  email: string;
  role: Role;
  status: "PENDING";
  expiresAt: Date;
  lastSentAt: Date;
  createdAt: Date;
  invitedByName: string | null;
};

export type InvitePreview = {
  organizationName: string;
  email: string;
  role: Role;
  expiresAt: Date;
  status: "PENDING" | "EXPIRED" | "CLOSED";
};

function publicInviteMessage() {
  return "If that email can be invited, we sent instructions.";
}

async function countActiveOwners(db: DbClient, organizationId: string) {
  return db.membership.count({
    where: { organizationId, status: "ACTIVE", role: "OWNER" },
  });
}

async function getMembershipForOrg(
  db: DbClient,
  organizationId: string,
  membershipId: string,
) {
  return db.membership.findFirst({
    where: { id: membershipId, ...forOrganization(organizationId) },
    include: { user: { select: { id: true, name: true, email: true } } },
  });
}

export async function listMembers(
  db: PrismaClient,
  input: { organizationId: string; q?: string; page?: number },
) {
  const page = Math.max(1, input.page ?? 1);
  const q = input.q?.trim();
  const where: Prisma.MembershipWhereInput = {
    organizationId: input.organizationId,
    status: "ACTIVE",
    ...(q
      ? {
          OR: [
            { user: { name: { contains: q, mode: "insensitive" } } },
            { user: { email: { contains: q, mode: "insensitive" } } },
          ],
        }
      : {}),
  };

  const [total, rows] = await Promise.all([
    db.membership.count({ where }),
    db.membership.findMany({
      where,
      include: { user: { select: { id: true, name: true, email: true } } },
      orderBy: [{ role: "asc" }, { user: { name: "asc" } }],
      skip: (page - 1) * MEMBERS_PAGE_SIZE,
      take: MEMBERS_PAGE_SIZE,
    }),
  ]);

  const items: PublicMember[] = [];
  for (const row of rows) {
    const role = parseMembershipRole(row.role);
    if (!role) continue;
    items.push({
      membershipId: row.id,
      userId: row.userId,
      name: row.user.name,
      email: row.user.email,
      role,
      status: "ACTIVE",
      createdAt: row.createdAt,
    });
  }

  return {
    items,
    total,
    page,
    pageCount: Math.max(1, Math.ceil(total / MEMBERS_PAGE_SIZE)),
  };
}

export async function listPendingInvitations(
  db: PrismaClient,
  input: { organizationId: string },
) {
  const now = new Date();
  const rows = await db.membershipInvitation.findMany({
    where: {
      organizationId: input.organizationId,
      status: "PENDING",
    },
    include: { invitedBy: { select: { name: true } } },
    orderBy: { createdAt: "desc" },
  });

  const items: PublicInvitation[] = [];
  for (const row of rows) {
    if (row.expiresAt.getTime() <= now.getTime()) {
      await db.membershipInvitation.update({
        where: { id: row.id },
        data: { status: "EXPIRED" },
      });
      continue;
    }
    const role = parseMembershipRole(row.role);
    if (!role || role === "OWNER") continue;
    items.push({
      id: row.id,
      email: row.email,
      role,
      status: "PENDING",
      expiresAt: row.expiresAt,
      lastSentAt: row.lastSentAt,
      createdAt: row.createdAt,
      invitedByName: row.invitedBy.name,
    });
  }
  return items;
}

export async function createInvitation(
  db: PrismaClient,
  input: {
    organizationId: string;
    actorUserId: string;
    actorRole: Role;
    data: InviteMemberInput;
  },
) {
  if (!canAssignRole(input.actorRole, input.data.role)) {
    throw new ConflictError("You do not have permission to assign that role.");
  }

  const email = normalizeEmail(input.data.email);
  const existingUser = await db.user.findUnique({ where: { email }, select: { id: true } });
  if (existingUser) {
    const active = await db.membership.findFirst({
      where: {
        userId: existingUser.id,
        organizationId: input.organizationId,
        status: "ACTIVE",
      },
    });
    if (active) {
      throw new ConflictError("That person is already a member of this organization.");
    }
  }

  const token = createMembershipInviteToken();
  const tokenHash = hashMembershipInviteToken(token);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + INVITE_EXPIRY_DAYS * 24 * 60 * 60 * 1000);

  const invitation = await db.$transaction(async (tx) => {
    await tx.membershipInvitation.updateMany({
      where: {
        organizationId: input.organizationId,
        email,
        status: "PENDING",
      },
      data: { status: "CANCELLED", cancelledAt: now },
    });

    return tx.membershipInvitation.create({
      data: {
        organizationId: input.organizationId,
        email,
        role: input.data.role,
        status: "PENDING",
        tokenHash,
        expiresAt,
        invitedByUserId: input.actorUserId,
        lastSentAt: now,
      },
    });
  });

  await writeAuditLog(
    {
      organizationId: input.organizationId,
      actorUserId: input.actorUserId,
      action: "member.invited",
      entityType: "invitation",
      entityId: invitation.id,
      metadata: { email, role: input.data.role, name: email },
    },
    db,
  );

  return {
    invitation,
    token,
    acceptPath: membershipInvitePath(token),
    publicMessage: publicInviteMessage(),
  };
}

export async function resendInvitation(
  db: PrismaClient,
  input: {
    organizationId: string;
    actorUserId: string;
    invitationId: string;
  },
) {
  const existing = await db.membershipInvitation.findFirst({
    where: {
      id: input.invitationId,
      organizationId: input.organizationId,
      status: "PENDING",
    },
  });
  if (!existing) {
    throw new NotFoundError("Invitation not found.");
  }
  if (existing.expiresAt.getTime() <= Date.now()) {
    await db.membershipInvitation.update({
      where: { id: existing.id },
      data: { status: "EXPIRED" },
    });
    throw new ConflictError("This invitation has expired. Send a new invitation.");
  }

  const token = createMembershipInviteToken();
  const tokenHash = hashMembershipInviteToken(token);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + INVITE_EXPIRY_DAYS * 24 * 60 * 60 * 1000);

  const invitation = await db.membershipInvitation.update({
    where: { id: existing.id },
    data: { tokenHash, expiresAt, lastSentAt: now },
  });

  await writeAuditLog(
    {
      organizationId: input.organizationId,
      actorUserId: input.actorUserId,
      action: "member.invite_resent",
      entityType: "invitation",
      entityId: invitation.id,
      metadata: { email: invitation.email, role: invitation.role, name: invitation.email },
    },
    db,
  );

  return { invitation, token, acceptPath: membershipInvitePath(token) };
}

export async function cancelInvitation(
  db: PrismaClient,
  input: {
    organizationId: string;
    actorUserId: string;
    invitationId: string;
  },
) {
  const existing = await db.membershipInvitation.findFirst({
    where: {
      id: input.invitationId,
      organizationId: input.organizationId,
      status: "PENDING",
    },
  });
  if (!existing) {
    throw new NotFoundError("Invitation not found.");
  }

  const now = new Date();
  const invitation = await db.membershipInvitation.update({
    where: { id: existing.id },
    data: { status: "CANCELLED", cancelledAt: now },
  });

  await writeAuditLog(
    {
      organizationId: input.organizationId,
      actorUserId: input.actorUserId,
      action: "member.invite_cancelled",
      entityType: "invitation",
      entityId: invitation.id,
      metadata: { email: invitation.email, role: invitation.role, name: invitation.email },
    },
    db,
  );

  return invitation;
}

export async function previewInvitation(db: PrismaClient, rawToken: string): Promise<InvitePreview | null> {
  const tokenHash = hashMembershipInviteToken(rawToken);
  const row = await db.membershipInvitation.findUnique({
    where: { tokenHash },
    include: { organization: { select: { name: true } } },
  });
  if (!row) return null;

  const role = parseMembershipRole(row.role);
  if (!role || role === "OWNER") return null;

  if (row.status !== "PENDING") {
    return {
      organizationName: row.organization.name,
      email: row.email,
      role,
      expiresAt: row.expiresAt,
      status: "CLOSED",
    };
  }

  if (row.expiresAt.getTime() <= Date.now()) {
    await db.membershipInvitation.update({
      where: { id: row.id },
      data: { status: "EXPIRED" },
    });
    return {
      organizationName: row.organization.name,
      email: row.email,
      role,
      expiresAt: row.expiresAt,
      status: "EXPIRED",
    };
  }

  return {
    organizationName: row.organization.name,
    email: row.email,
    role,
    expiresAt: row.expiresAt,
    status: "PENDING",
  };
}

export async function acceptInvitation(
  db: PrismaClient,
  input: {
    rawToken: string;
    userId: string;
    userEmail: string;
  },
) {
  const tokenHash = hashMembershipInviteToken(input.rawToken);
  const email = normalizeEmail(input.userEmail);

  const result = await db.$transaction(async (tx) => {
    const invite = await tx.membershipInvitation.findUnique({
      where: { tokenHash },
      include: { organization: { select: { id: true, name: true } } },
    });
    if (!invite || invite.status !== "PENDING") {
      throw new ConflictError("This invitation is no longer valid.");
    }
    if (invite.expiresAt.getTime() <= Date.now()) {
      await tx.membershipInvitation.update({
        where: { id: invite.id },
        data: { status: "EXPIRED" },
      });
      throw new ConflictError("This invitation has expired.");
    }
    if (normalizeEmail(invite.email) !== email) {
      throw new ConflictError("Sign in with the email address this invitation was sent to.");
    }

    const role = parseMembershipRole(invite.role);
    if (!role || role === "OWNER") {
      throw new ConflictError("This invitation is no longer valid.");
    }

    const existing = await tx.membership.findUnique({
      where: {
        userId_organizationId: {
          userId: input.userId,
          organizationId: invite.organizationId,
        },
      },
    });

    let membershipId: string;
    if (existing) {
      if (existing.status === "ACTIVE") {
        throw new ConflictError("You are already a member of this organization.");
      }
      const updated = await tx.membership.update({
        where: { id: existing.id },
        data: { status: "ACTIVE", role },
      });
      membershipId = updated.id;
    } else {
      const created = await tx.membership.create({
        data: {
          userId: input.userId,
          organizationId: invite.organizationId,
          role,
          status: "ACTIVE",
        },
      });
      membershipId = created.id;
    }

    const accepted = await tx.membershipInvitation.updateMany({
      where: { id: invite.id, status: "PENDING", tokenHash },
      data: {
        status: "ACCEPTED",
        acceptedAt: new Date(),
        acceptedUserId: input.userId,
      },
    });
    if (accepted.count !== 1) {
      throw new ConflictError("This invitation is no longer valid.");
    }

    return {
      organizationId: invite.organizationId,
      organizationName: invite.organization.name,
      membershipId,
      role,
      email: invite.email,
    };
  });

  await writeAuditLog(
    {
      organizationId: result.organizationId,
      actorUserId: input.userId,
      action: "member.joined",
      entityType: "membership",
      entityId: result.membershipId,
      metadata: { email: result.email, role: result.role, name: result.email },
    },
    db,
  );

  return result;
}

export async function changeMemberRole(
  db: PrismaClient,
  input: {
    organizationId: string;
    actorUserId: string;
    actorRole: Role;
    membershipId: string;
    data: ChangeMemberRoleInput;
  },
) {
  const nextRole = input.data.role;
  if (!isRole(nextRole)) {
    throw new ConflictError("Choose a valid role.");
  }
  if (!canAssignRole(input.actorRole, nextRole)) {
    throw new ConflictError("You do not have permission to assign that role.");
  }

  const membership = await db.$transaction(async (tx) => {
    const row = await getMembershipForOrg(tx, input.organizationId, input.membershipId);
    if (!row || row.status !== "ACTIVE") {
      throw new NotFoundError("Member not found.");
    }
    const currentRole = parseMembershipRole(row.role);
    if (!currentRole) {
      throw new NotFoundError("Member not found.");
    }
    if (!canModifyMember(input.actorRole, currentRole)) {
      throw new ConflictError("You do not have permission to change this member.");
    }
    if (currentRole === nextRole) {
      return { row, currentRole, nextRole, unchanged: true as const };
    }

    if (currentRole === "OWNER" && nextRole !== "OWNER") {
      const owners = await countActiveOwners(tx, input.organizationId);
      if (owners <= 1) {
        throw new ConflictError("The organization must keep at least one owner.");
      }
    }

    const updated = await tx.membership.update({
      where: { id: row.id },
      data: { role: nextRole },
      include: { user: { select: { id: true, name: true, email: true } } },
    });
    return { row: updated, currentRole, nextRole, unchanged: false as const };
  });

  if (!membership.unchanged) {
    await writeAuditLog(
      {
        organizationId: input.organizationId,
        actorUserId: input.actorUserId,
        action: "member.role_changed",
        entityType: "membership",
        entityId: membership.row.id,
        metadata: {
          name: membership.row.user.name,
          email: membership.row.user.email,
          fromRole: membership.currentRole,
          toRole: membership.nextRole,
          role: membership.nextRole,
        },
      },
      db,
    );
  }

  return {
    membershipId: membership.row.id,
    userId: membership.row.userId,
    email: membership.row.user.email,
    name: membership.row.user.name,
    fromRole: membership.currentRole,
    toRole: membership.nextRole,
    unchanged: membership.unchanged,
  };
}

export async function revokeMember(
  db: PrismaClient,
  input: {
    organizationId: string;
    actorUserId: string;
    actorRole: Role;
    membershipId: string;
  },
) {
  const result = await db.$transaction(async (tx) => {
    const row = await getMembershipForOrg(tx, input.organizationId, input.membershipId);
    if (!row || row.status !== "ACTIVE") {
      throw new NotFoundError("Member not found.");
    }
    const currentRole = parseMembershipRole(row.role);
    if (!currentRole) {
      throw new NotFoundError("Member not found.");
    }
    if (!canModifyMember(input.actorRole, currentRole)) {
      throw new ConflictError("You do not have permission to remove this member.");
    }

    if (currentRole === "OWNER") {
      const owners = await countActiveOwners(tx, input.organizationId);
      if (owners <= 1) {
        throw new ConflictError("The organization must keep at least one owner.");
      }
    }

    if (row.userId === input.actorUserId && currentRole === "OWNER") {
      const owners = await countActiveOwners(tx, input.organizationId);
      if (owners <= 1) {
        throw new ConflictError("You cannot remove yourself as the only owner.");
      }
    }

    const updated = await tx.membership.update({
      where: { id: row.id },
      data: { status: "REVOKED" },
      include: { user: { select: { id: true, name: true, email: true } } },
    });

    return { updated, currentRole };
  });

  await writeAuditLog(
    {
      organizationId: input.organizationId,
      actorUserId: input.actorUserId,
      action: "member.revoked",
      entityType: "membership",
      entityId: result.updated.id,
      metadata: {
        name: result.updated.user.name,
        email: result.updated.user.email,
        role: result.currentRole,
      },
    },
    db,
  );

  return {
    membershipId: result.updated.id,
    userId: result.updated.userId,
    email: result.updated.user.email,
    name: result.updated.user.name,
    role: result.currentRole,
  };
}
