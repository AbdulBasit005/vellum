import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { PrismaClient } from "@prisma/client";
import { handleListActivity } from "@/features/activity/access";
import { handleCreateClient } from "@/features/clients/access";
import { handleCreateContract, handleIssueContract } from "@/features/contracts/access";
import { handleCreateInvoice, handleIssueInvoice } from "@/features/invoices/access";
import { handleRecordPayment } from "@/features/payments/access";
import { handleCreateTemplate } from "@/features/templates/access";
import { ACTIVITY_PAGE_SIZE } from "@/features/activity/schema";
import { API_FORBIDDEN, API_UNAUTHENTICATED } from "@/server/api-auth";
import { writeAuditLog } from "@/server/audit";
import { createTestDb, resetDb, seedTwoOrganizations } from "@/test/client-harness";

const SECRET = "ORG-B-AUDIT-SECRET";

let db: PrismaClient;

beforeAll(async () => {
  db = await createTestDb();
}, 30_000);

afterAll(async () => {
  await db?.$disconnect();
});

beforeEach(async () => {
  await resetDb(db);
});

function invoiceBody(clientId: string, extras: Record<string, unknown> = {}) {
  return {
    clientId,
    currency: "USD",
    dueAt: "2026-09-01",
    notes: "Net 15",
    paymentTerms: "Due on receipt",
    discount: "0",
    taxPercent: "0",
    taxLabel: "VAT",
    lines: [{ description: "Retainer", quantity: "1", unitPrice: "100.00" }],
    ...extras,
  };
}

async function setMembership(
  userId: string,
  organizationId: string,
  data: { role?: string; status?: string },
) {
  await db.membership.update({
    where: { userId_organizationId: { userId, organizationId } },
    data,
  });
}

function leaksSecret(body: unknown) {
  return JSON.stringify(body).includes(SECRET);
}

describe("activity permissions and isolation", () => {
  it("lets owners and viewers read organization activity", async () => {
    const seed = await seedTwoOrganizations(db);
    await handleCreateClient(db, seed.sessionOwnerA, { name: "Alpha Co" });

    const owner = await handleListActivity(db, seed.sessionOwnerA, {});
    expect(owner.status).toBe(200);
    if (owner.status !== 200) return;
    expect(owner.body.items.some((item) => item.action === "client.created")).toBe(true);
    expect(owner.body.items[0]?.headline).toContain("created");

    const viewer = await handleListActivity(db, seed.sessionViewerA, {});
    expect(viewer.status).toBe(200);
  });

  it("rejects members, anonymous callers, and revoked memberships", async () => {
    const seed = await seedTwoOrganizations(db);
    await handleCreateClient(db, seed.sessionOwnerA, { name: "Alpha Co" });

    const member = await handleListActivity(db, seed.sessionMemberA, {});
    expect(member.status).toBe(403);
    expect(member.body).toEqual({ error: API_FORBIDDEN });

    const anonymous = await handleListActivity(db, null, {});
    expect(anonymous.status).toBe(401);
    expect(anonymous.body).toEqual({ error: API_UNAUTHENTICATED });

    await setMembership(seed.adminA.id, seed.orgA.id, { status: "REVOKED" });
    const revoked = await handleListActivity(db, seed.sessionAdminA, {});
    expect(revoked.status).toBe(403);
    expect(revoked.body).toEqual({ error: API_FORBIDDEN });
  });

  it("does not leak Organization B events and ignores client-supplied organizationId", async () => {
    const seed = await seedTwoOrganizations(db);
    await handleCreateClient(db, seed.sessionOwnerA, { name: "Alpha Co" });
    await handleCreateClient(db, seed.sessionOwnerB, { name: SECRET });

    const list = await handleListActivity(db, seed.sessionOwnerA, {
      organizationId: seed.orgB.id,
    });
    expect(list.status).toBe(200);
    if (list.status !== 200) return;
    expect(leaksSecret(list.body)).toBe(false);
    expect(JSON.stringify(list.body)).not.toContain(seed.orgB.id);
    expect(list.body.items.some((item) => item.headline.includes("Alpha"))).toBe(true);
    expect(list.body.items.some((item) => item.headline.includes(SECRET))).toBe(false);
  });
});

describe("activity pagination, filters, and newest-first order", () => {
  it("returns newest events first and paginates with a cursor", async () => {
    const seed = await seedTwoOrganizations(db);
    for (let index = 0; index < ACTIVITY_PAGE_SIZE + 2; index += 1) {
      await db.auditLog.create({
        data: {
          organizationId: seed.orgA.id,
          actorUserId: seed.ownerA.id,
          action: "client.created",
          entityType: "client",
          entityId: `client-${index}`,
          metadata: JSON.stringify({ name: `Acme ${String(index).padStart(3, "0")}` }),
          createdAt: new Date(Date.UTC(2026, 0, 1, 0, 0, index)),
        },
      });
    }

    const first = await handleListActivity(db, seed.sessionOwnerA, {});
    expect(first.status).toBe(200);
    if (first.status !== 200) return;
    expect(first.body.items).toHaveLength(ACTIVITY_PAGE_SIZE);
    expect(first.body.nextCursor).toBeTruthy();
    expect(first.body.items[0]?.headline).toContain("Acme 051");
    expect(first.body.items[1]?.headline).toContain("Acme 050");

    const second = await handleListActivity(db, seed.sessionOwnerA, {
      cursor: first.body.nextCursor ?? undefined,
    });
    expect(second.status).toBe(200);
    if (second.status !== 200) return;
    expect(second.body.items).toHaveLength(2);
    expect(second.body.nextCursor).toBeNull();
    expect(second.body.items[0]?.headline).toContain("Acme 001");
  });

  it("filters by actor, action, entity type, and date range without leaving the organization", async () => {
    const seed = await seedTwoOrganizations(db);
    await handleCreateClient(db, seed.sessionOwnerA, { name: "Alpha Co" });
    await handleCreateTemplate(db, seed.sessionAdminA, { name: "MSA" });
    await handleCreateClient(db, seed.sessionOwnerB, { name: SECRET });

    const byActor = await handleListActivity(db, seed.sessionOwnerA, { actorUserId: seed.adminA.id });
    expect(byActor.status).toBe(200);
    if (byActor.status !== 200) return;
    expect(byActor.body.items.every((item) => item.action === "template.created")).toBe(true);
    expect(leaksSecret(byActor.body)).toBe(false);

    const byAction = await handleListActivity(db, seed.sessionOwnerA, { action: "client.created" });
    expect(byAction.status).toBe(200);
    if (byAction.status !== 200) return;
    expect(byAction.body.items.every((item) => item.action === "client.created")).toBe(true);

    const byType = await handleListActivity(db, seed.sessionOwnerA, { entityType: "template" });
    expect(byType.status).toBe(200);
    if (byType.status !== 200) return;
    expect(byType.body.items.every((item) => item.entityType === "template")).toBe(true);

    const byDate = await handleListActivity(db, seed.sessionOwnerA, {
      from: "2099-01-01",
      to: "2099-01-02",
    });
    expect(byDate.status).toBe(200);
    if (byDate.status !== 200) return;
    expect(byDate.body.items).toHaveLength(0);
  });
});

describe("activity append-only behavior and metadata allowlist", () => {
  it("does not mutate audit rows when listing and hides sensitive metadata", async () => {
    const seed = await seedTwoOrganizations(db);
    await writeAuditLog(
      {
        organizationId: seed.orgA.id,
        actorUserId: null,
        action: "signature.completed",
        entityType: "contract",
        entityId: "contract-1",
        metadata: {
          number: "VL-00031",
          token: "portal-token-secret",
          signedDocumentSha256: "abc123hash",
          signerEmail: "signer@example.com",
          ip: "10.0.0.8",
          userAgent: "SecretAgent/1.0",
          sourceDocumentSha256: "source-hash",
        },
      },
      db,
    );

    const before = await db.auditLog.findMany({ where: { organizationId: seed.orgA.id } });
    const list = await handleListActivity(db, seed.sessionOwnerA, {});
    expect(list.status).toBe(200);
    if (list.status !== 200) return;

    const after = await db.auditLog.findMany({ where: { organizationId: seed.orgA.id } });
    expect(after).toEqual(before);
    expect(JSON.stringify(list.body)).not.toMatch(
      /portal-token-secret|abc123hash|signer@example.com|10\.0\.0\.8|SecretAgent|source-hash/,
    );
    expect(list.body.items[0]?.headline).toContain("Client signed");
    expect(list.body.items[0]?.metadata.some((item) => item.key === "number")).toBe(true);
    expect(
      list.body.items[0]?.metadata.some((item) => /token|hash|email|ip|userAgent/i.test(item.key)),
    ).toBe(false);
  });

  it("surfaces events already written by clients, contracts, templates, invoices, and payments", async () => {
    const seed = await seedTwoOrganizations(db);
    const sessionA = { ...seed.sessionOwnerA, organizationName: "Northwind", userName: "Owner A" };

    const client = await handleCreateClient(db, sessionA, { name: "Alpha Co" });
    expect(client.status).toBe(201);
    if (client.status !== 201) return;

    const template = await handleCreateTemplate(db, sessionA, { name: "MSA" });
    expect(template.status).toBe(201);

    const contract = await handleCreateContract(db, sessionA, {
      clientId: seed.clientA.id,
      title: "Alpha MSA",
    });
    expect(contract.status).toBe(201);
    if (contract.status !== 201) return;
    await handleIssueContract(db, sessionA, contract.body.contract.id);

    const invoice = await handleCreateInvoice(
      db,
      sessionA,
      invoiceBody(seed.clientA.id, { number: "INV-00042" }),
    );
    expect(invoice.status).toBe(201);
    if (invoice.status !== 201) return;
    await handleIssueInvoice(db, sessionA, invoice.body.invoice.id);
    await handleRecordPayment(db, sessionA, {
      invoiceId: invoice.body.invoice.id,
      amount: "25.00",
      method: "CASH",
      receivedAt: "2026-08-20",
    });

    const list = await handleListActivity(db, sessionA, {});
    expect(list.status).toBe(200);
    if (list.status !== 200) return;
    const actions = list.body.items.map((item) => item.action);
    expect(actions).toEqual(
      expect.arrayContaining([
        "client.created",
        "template.created",
        "contract.created",
        "contract.issued",
        "invoice.created",
        "invoice.issued",
        "payment.recorded",
      ]),
    );
  });
});
