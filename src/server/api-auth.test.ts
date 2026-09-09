import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { PrismaClient } from "@prisma/client";
import {
  handleCreateClient,
  handleGetClient,
  handleListClients,
  handleUpdateClient,
} from "@/features/clients/access";
import { handleCreateContract, handleListContracts } from "@/features/contracts/access";
import { handleCreateInvoice, handleGetInvoice, handleListInvoices } from "@/features/invoices/access";
import { handleListPayments, handleRecordPayment } from "@/features/payments/access";
import { handleCreateTemplate, handleListTemplates } from "@/features/templates/access";
import {
  API_FORBIDDEN,
  API_UNAUTHENTICATED,
  authorizeApiRequest,
  resolveLiveApiSession,
  type ApiAuthIdentity,
} from "@/server/api-auth";
import { createTestDb, resetDb, seedTwoOrganizations } from "@/test/client-harness";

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

/** Simulates a JWT that still carries org/role claims after the database changed. */
function staleJwt(userId: string, organizationId: string, role: string): ApiAuthIdentity {
  return { userId, organizationId, role };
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

describe("live membership vs stale JWT claims", () => {
  it("allows active OWNER, ADMIN, MEMBER, and VIEWER with matching JWT claims", async () => {
    const seed = await seedTwoOrganizations(db);

    const ownerRead = await handleListClients(db, seed.sessionOwnerA, {});
    const ownerWrite = await handleCreateClient(db, seed.sessionOwnerA, { name: "Owner Client" });
    const adminRead = await handleListClients(db, seed.sessionAdminA, {});
    const adminWrite = await handleCreateClient(db, seed.sessionAdminA, { name: "Admin Client" });
    const memberRead = await handleListClients(db, seed.sessionMemberA, {});
    const memberWrite = await handleCreateClient(db, seed.sessionMemberA, { name: "Member Client" });
    const viewerRead = await handleListClients(db, seed.sessionViewerA, {});
    const viewerWrite = await handleCreateClient(db, seed.sessionViewerA, { name: "Viewer Client" });

    expect(ownerRead.status).toBe(200);
    expect(ownerWrite.status).toBe(201);
    expect(adminRead.status).toBe(200);
    expect(adminWrite.status).toBe(201);
    expect(memberRead.status).toBe(200);
    expect(memberWrite.status).toBe(201);
    expect(viewerRead.status).toBe(200);
    expect(viewerWrite.status).toBe(403);
    expect(viewerWrite.body).toEqual({ error: API_FORBIDDEN });
  });

  it("rejects a revoked membership immediately even when the JWT still says ADMIN", async () => {
    const seed = await seedTwoOrganizations(db);
    const jwt = staleJwt(seed.adminA.id, seed.orgA.id, "ADMIN");

    const before = await handleListClients(db, jwt, {});
    expect(before.status).toBe(200);

    await setMembership(seed.adminA.id, seed.orgA.id, { status: "REVOKED" });

    const read = await handleListClients(db, jwt, {});
    const write = await handleCreateClient(db, jwt, { name: "After revoke" });
    const invoices = await handleListInvoices(db, jwt, {});
    const payments = await handleListPayments(db, jwt, {});
    const resolved = await resolveLiveApiSession(db, jwt);

    expect(read.status).toBe(403);
    expect(write.status).toBe(403);
    expect(invoices.status).toBe(403);
    expect(payments.status).toBe(403);
    expect(read.body).toEqual({ error: API_FORBIDDEN });
    expect(write.body).toEqual({ error: API_FORBIDDEN });
    expect(resolved).toEqual({ ok: false, response: { status: 403, body: { error: API_FORBIDDEN } } });
  });

  it("demotes ADMIN to MEMBER immediately: JWT still ADMIN, admin-only permission is 403", async () => {
    const seed = await seedTwoOrganizations(db);
    const jwt = staleJwt(seed.adminA.id, seed.orgA.id, "ADMIN");

    const before = await authorizeApiRequest(db, jwt, "members:manage");
    expect(before.ok).toBe(true);

    await setMembership(seed.adminA.id, seed.orgA.id, { role: "MEMBER" });

    const adminOnly = await authorizeApiRequest(db, jwt, "members:manage");
    const memberWrite = await handleCreateClient(db, jwt, { name: "Still a member write" });
    const live = await resolveLiveApiSession(db, jwt);

    expect(adminOnly).toEqual({ ok: false, response: { status: 403, body: { error: API_FORBIDDEN } } });
    expect(memberWrite.status).toBe(201);
    expect(live.ok).toBe(true);
    if (live.ok) expect(live.role).toBe("MEMBER");
  });

  it("demotes ADMIN to VIEWER immediately: JWT still ADMIN, write APIs are 403", async () => {
    const seed = await seedTwoOrganizations(db);
    const jwt = staleJwt(seed.adminA.id, seed.orgA.id, "ADMIN");

    await setMembership(seed.adminA.id, seed.orgA.id, { role: "VIEWER" });

    const clientWrite = await handleCreateClient(db, jwt, { name: "Should fail" });
    const clientRead = await handleListClients(db, jwt, {});
    const contractWrite = await handleCreateContract(db, jwt, {
      title: "Should fail",
      clientId: seed.clientA.id,
    });
    const invoiceWrite = await handleCreateInvoice(db, jwt, {
      clientId: seed.clientA.id,
      currency: "USD",
      dueAt: "2026-09-01",
      lines: [{ description: "Work", quantity: "1", unitPrice: "10.00" }],
    });
    const templateWrite = await handleCreateTemplate(db, jwt, { name: "Should fail" });
    const paymentWrite = await handleRecordPayment(db, jwt, {
      invoiceId: "inv_missing",
      amount: "10.00",
      method: "CASH",
      receivedAt: "2026-08-20",
    });

    expect(clientWrite.status).toBe(403);
    expect(clientRead.status).toBe(200);
    expect(contractWrite.status).toBe(403);
    expect(invoiceWrite.status).toBe(403);
    expect(templateWrite.status).toBe(403);
    expect(paymentWrite.status).toBe(403);
  });

  it("promotes MEMBER permissions immediately: JWT still VIEWER, write APIs are allowed", async () => {
    const seed = await seedTwoOrganizations(db);
    const jwt = staleJwt(seed.viewerA.id, seed.orgA.id, "VIEWER");

    const before = await handleCreateClient(db, jwt, { name: "Still a viewer" });
    expect(before.status).toBe(403);

    await setMembership(seed.viewerA.id, seed.orgA.id, { role: "MEMBER" });

    const write = await handleCreateClient(db, jwt, { name: "Promoted member" });
    const list = await handleListTemplates(db, jwt, {});
    const live = await resolveLiveApiSession(db, jwt);

    expect(write.status).toBe(201);
    expect(list.status).toBe(200);
    expect(live.ok).toBe(true);
    if (live.ok) expect(live.role).toBe("MEMBER");
  });

  it("keeps Organization A off Organization B resources after a stale JWT", async () => {
    const seed = await seedTwoOrganizations(db);
    const jwt = staleJwt(seed.ownerA.id, seed.orgA.id, "OWNER");

    const own = await handleGetClient(db, jwt, seed.clientA.id);
    const other = await handleGetClient(db, jwt, seed.clientB.id);
    const contracts = await handleListContracts(db, jwt, {});
    const invoices = await handleListInvoices(db, jwt, {});

    expect(own.status).toBe(200);
    expect(other.status).toBe(404);
    expect(other.body).toEqual({ error: "Client not found." });
    expect(contracts.status).toBe(200);
    expect(invoices.status).toBe(200);
    if (contracts.status === 200) expect(contracts.body.items).toHaveLength(0);
  });

  it("ignores a client-supplied organizationId and a forged JWT organizationId", async () => {
    const seed = await seedTwoOrganizations(db);
    const jwt = staleJwt(seed.memberA.id, seed.orgA.id, "MEMBER");

    const created = await handleCreateClient(db, jwt, {
      name: "Planted",
      organizationId: seed.orgB.id,
      role: "OWNER",
    });
    expect(created.status).toBe(201);
    if (created.status !== 201) return;
    expect(created.body.client.organizationId).toBe(seed.orgA.id);

    const forgedOrg = staleJwt(seed.ownerA.id, seed.orgB.id, "OWNER");
    const leaked = await handleGetClient(db, forgedOrg, seed.clientB.id);
    const listed = await handleListClients(db, forgedOrg, {});
    expect(leaked.status).toBe(404);
    expect(listed.status).toBe(200);
    if (listed.status === 200) {
      expect(listed.body.items.some((item: { id: string }) => item.id === seed.clientB.id)).toBe(false);
      expect(listed.body.items.some((item: { id: string }) => item.id === seed.clientA.id)).toBe(true);
    }
  });

  it("ignores a client-supplied role and a stale JWT role claim", async () => {
    const seed = await seedTwoOrganizations(db);
    const jwt = staleJwt(seed.viewerA.id, seed.orgA.id, "OWNER");

    const write = await handleCreateClient(db, jwt, { name: "Escalation", role: "ADMIN" });
    const update = await handleUpdateClient(db, jwt, seed.clientA.id, {
      name: "Hijack",
      role: "OWNER",
    });
    const invoice = await handleGetInvoice(db, jwt, "missing");

    expect(write.status).toBe(403);
    expect(update.status).toBe(403);
    expect(invoice.status).toBe(404);
    expect(write.body).toEqual({ error: API_FORBIDDEN });
  });

  it("returns 401 for missing identity and 403 for a signed-in user with no membership", async () => {
    const seed = await seedTwoOrganizations(db);

    const missing = await resolveLiveApiSession(db, null);
    expect(missing).toEqual({
      ok: false,
      response: { status: 401, body: { error: API_UNAUTHENTICATED } },
    });

    await setMembership(seed.viewerA.id, seed.orgA.id, { status: "REVOKED" });
    const noOrg = await authorizeApiRequest(
      db,
      staleJwt(seed.viewerA.id, seed.orgA.id, "VIEWER"),
      "clients:read",
    );
    expect(noOrg).toEqual({ ok: false, response: { status: 403, body: { error: API_FORBIDDEN } } });
  });
});
