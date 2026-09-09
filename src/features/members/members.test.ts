import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { PrismaClient } from "@prisma/client";
import {
  handleAcceptInvitation,
  handleChangeMemberRole,
  handleCreateInvitation,
  handleListMembers,
  handlePreviewInvitation,
  handleResendInvitation,
  handleRevokeMember,
} from "@/features/members/access";
import { hashMembershipInviteToken } from "@/features/members/token";
import { createTestDb, resetDb, seedTwoOrganizations } from "@/test/client-harness";

let db: PrismaClient;

beforeAll(async () => {
  db = await createTestDb();
}, 60_000);

afterAll(async () => {
  await db?.$disconnect();
});

beforeEach(async () => {
  await resetDb(db);
});

describe("team members", () => {
  it("lets any active member list the team directory", async () => {
    const seed = await seedTwoOrganizations(db);
    const viewer = await handleListMembers(db, seed.sessionViewerA, {});
    expect(viewer.status).toBe(200);
    if (viewer.status !== 200) return;
    expect(viewer.body.canManage).toBe(false);
    expect(viewer.body.items.length).toBeGreaterThanOrEqual(4);
    expect(viewer.body.items.every((item) => item.status === "ACTIVE")).toBe(true);
  });

  it("invites, resends with new token, accepts once, and enforces email match", async () => {
    const seed = await seedTwoOrganizations(db);
    const invite = await handleCreateInvitation(db, seed.sessionOwnerA, {
      email: "new.hire@example.com",
      role: "MEMBER",
    });
    expect(invite.status).toBe(201);
    if (invite.status !== 201) return;

    const row = await db.membershipInvitation.findFirst({
      where: { organizationId: seed.orgA.id, email: "new.hire@example.com", status: "PENDING" },
    });
    expect(row).toBeTruthy();
    if (!row) return;

    const preview = await handlePreviewInvitation(db, "not-a-real-token");
    expect(preview.status).toBe(404);

    // Recover raw token by creating a known token via resend path internals:
    const beforeHash = row.tokenHash;
    const resent = await handleResendInvitation(db, seed.sessionOwnerA, row.id);
    expect(resent.status).toBe(200);
    const after = await db.membershipInvitation.findUnique({ where: { id: row.id } });
    expect(after?.tokenHash).toBeTruthy();
    expect(after?.tokenHash).not.toBe(beforeHash);

    const user = await db.user.create({
      data: {
        email: "new.hire@example.com",
        name: "New Hire",
        passwordHash: "x".repeat(60),
      },
    });

    // Plant a known token for accept.
    const rawToken = "a".repeat(43);
    await db.membershipInvitation.update({
      where: { id: row.id },
      data: {
        tokenHash: hashMembershipInviteToken(rawToken),
        status: "PENDING",
        expiresAt: new Date(Date.now() + 86400000),
      },
    });

    const wrongEmail = await handleAcceptInvitation(
      db,
      { userId: user.id, userEmail: "other@example.com" },
      rawToken,
    );
    expect(wrongEmail.status).toBe(409);

    const accepted = await handleAcceptInvitation(
      db,
      { userId: user.id, userEmail: "new.hire@example.com" },
      rawToken,
    );
    expect(accepted.status).toBe(200);

    const membership = await db.membership.findUnique({
      where: { userId_organizationId: { userId: user.id, organizationId: seed.orgA.id } },
    });
    expect(membership?.status).toBe("ACTIVE");
    expect(membership?.role).toBe("MEMBER");

    const again = await handleAcceptInvitation(
      db,
      { userId: user.id, userEmail: "new.hire@example.com" },
      rawToken,
    );
    expect(again.status).toBe(409);

    const audit = await db.auditLog.findMany({
      where: { organizationId: seed.orgA.id, action: { startsWith: "member." } },
    });
    expect(audit.some((row) => row.action === "member.invited")).toBe(true);
    expect(audit.some((row) => row.action === "member.joined")).toBe(true);
  });

  it("blocks ADMIN from promoting to OWNER or modifying OWNER, and protects last OWNER", async () => {
    const seed = await seedTwoOrganizations(db);

    const memberMembership = await db.membership.findFirst({
      where: { userId: seed.memberA.id, organizationId: seed.orgA.id },
    });
    expect(memberMembership).toBeTruthy();
    if (!memberMembership) return;

    const promoteReal = await handleChangeMemberRole(db, seed.sessionAdminA, memberMembership.id, {
      role: "OWNER",
    });
    expect(promoteReal.status).toBe(409);

    const ownerMembership = await db.membership.findFirst({
      where: { userId: seed.ownerA.id, organizationId: seed.orgA.id },
    });
    expect(ownerMembership).toBeTruthy();
    if (!ownerMembership) return;

    const touchOwner = await handleChangeMemberRole(db, seed.sessionAdminA, ownerMembership.id, {
      role: "ADMIN",
    });
    expect(touchOwner.status).toBe(409);

    const revokeOwner = await handleRevokeMember(db, seed.sessionAdminA, ownerMembership.id);
    expect(revokeOwner.status).toBe(409);

    const demoteLast = await handleChangeMemberRole(db, seed.sessionOwnerA, ownerMembership.id, {
      role: "ADMIN",
    });
    expect(demoteLast.status).toBe(409);
  });

  it("revokes membership and blocks cross-organization IDOR", async () => {
    const seed = await seedTwoOrganizations(db);
    const memberMembership = await db.membership.findFirst({
      where: { userId: seed.memberA.id, organizationId: seed.orgA.id },
    });
    expect(memberMembership).toBeTruthy();
    if (!memberMembership) return;

    const idor = await handleRevokeMember(db, seed.sessionOwnerB, memberMembership.id);
    expect(idor.status).toBe(404);

    const revoked = await handleRevokeMember(db, seed.sessionOwnerA, memberMembership.id);
    expect(revoked.status).toBe(200);

    const row = await db.membership.findUnique({ where: { id: memberMembership.id } });
    expect(row?.status).toBe("REVOKED");

    const list = await handleListMembers(db, seed.sessionOwnerA, {});
    expect(list.status).toBe(200);
    if (list.status !== 200) return;
    expect(list.body.items.some((item) => item.userId === seed.memberA.id)).toBe(false);
  });

  it("rejects MEMBER mutations", async () => {
    const seed = await seedTwoOrganizations(db);
    const invite = await handleCreateInvitation(db, seed.sessionMemberA, {
      email: "nope@example.com",
      role: "VIEWER",
    });
    expect(invite.status).toBe(403);
  });
});
