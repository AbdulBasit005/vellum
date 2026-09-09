import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { PrismaClient } from "@prisma/client";
import {
  handleCreateClient,
  handleGetClient,
  handleListClients,
  handleUpdateClient,
  responseLeaksClient,
} from "@/features/clients/access";
import { getClientForOrg } from "@/features/clients/service";
import { createTestDb, resetDb, seedTwoOrganizations } from "@/test/client-harness";

const SECRET = "Client Bravo Secret";
const SECRET_NOTE = "SECRET_NOTE_ORG_B";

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

describe("client tenant isolation", () => {
  it("lets Organization A read its own client", async () => {
    const seed = await seedTwoOrganizations(db);

    const result = await handleGetClient(db, seed.sessionOwnerA, seed.clientA.id);

    expect(result.status).toBe(200);
    if (result.status !== 200) return;
    expect(result.body.client.id).toBe(seed.clientA.id);
    expect(result.body.client.name).toBe("Client Alpha");
    expect(result.body.client.organizationId).toBe(seed.orgA.id);
  });

  it("does not let Organization A read Organization B's client", async () => {
    const seed = await seedTwoOrganizations(db);

    const result = await handleGetClient(db, seed.sessionOwnerA, seed.clientB.id);

    expect(result.status).toBe(404);
    expect(result.body).toEqual({ error: "Client not found." });
    expect(responseLeaksClient(result.body, SECRET)).toBe(false);
    expect(responseLeaksClient(result.body, SECRET_NOTE)).toBe(false);
    expect(responseLeaksClient(result.body, seed.clientB.email ?? "")).toBe(false);
    expect(responseLeaksClient(result.body, seed.orgB.id)).toBe(false);
  });

  it("never includes Organization B clients in Organization A list results", async () => {
    const seed = await seedTwoOrganizations(db);

    const result = await handleListClients(db, seed.sessionOwnerA, { q: "Bravo" });

    expect(result.status).toBe(200);
    if (result.status !== 200) return;
    expect(result.body.items).toHaveLength(0);
    expect(responseLeaksClient(result.body, SECRET)).toBe(false);
    expect(responseLeaksClient(result.body, SECRET_NOTE)).toBe(false);
  });

  it("ignores a client-supplied organizationId when creating", async () => {
    const seed = await seedTwoOrganizations(db);

    const result = await handleCreateClient(db, seed.sessionMemberA, {
      name: "Planted In B",
      organizationId: seed.orgB.id,
    });

    expect(result.status).toBe(201);
    if (result.status !== 201) return;
    expect(result.body.client.organizationId).toBe(seed.orgA.id);
    expect(result.body.client.organizationId).not.toBe(seed.orgB.id);

    const plantedInB = await getClientForOrg(db, {
      organizationId: seed.orgB.id,
      clientId: result.body.client.id,
    });
    expect(plantedInB).toBeNull();
  });

  it("does not mutate Organization B when Organization A tries to edit that client", async () => {
    const seed = await seedTwoOrganizations(db);

    const result = await handleUpdateClient(db, seed.sessionOwnerA, seed.clientB.id, {
      name: "Hijacked",
    });

    expect(result.status).toBe(404);
    expect(responseLeaksClient(result.body, SECRET)).toBe(false);

    const stillB = await db.client.findUnique({ where: { id: seed.clientB.id } });
    expect(stillB?.name).toBe(SECRET);
    expect(stillB?.notes).toBe(SECRET_NOTE);
    expect(stillB?.organizationId).toBe(seed.orgB.id);
  });
});

describe("client permission policy", () => {
  it("lets a viewer read a client", async () => {
    const seed = await seedTwoOrganizations(db);
    const result = await handleGetClient(db, seed.sessionViewerA, seed.clientA.id);
    expect(result.status).toBe(200);
  });

  it("does not let a viewer edit a client", async () => {
    const seed = await seedTwoOrganizations(db);
    const result = await handleUpdateClient(db, seed.sessionViewerA, seed.clientA.id, {
      name: "Should Fail",
    });
    expect(result.status).toBe(403);
    expect(result.body).toEqual({ error: "You do not have permission to do that." });

    const unchanged = await db.client.findUnique({ where: { id: seed.clientA.id } });
    expect(unchanged?.name).toBe("Client Alpha");
  });

  it("lets an admin create and edit a client", async () => {
    const seed = await seedTwoOrganizations(db);
    const created = await handleCreateClient(db, seed.sessionAdminA, {
      name: "Admin Created",
    });
    expect(created.status).toBe(201);
    if (created.status !== 201) return;

    const updated = await handleUpdateClient(db, seed.sessionAdminA, created.body.client.id, {
      name: "Admin Edited",
    });
    expect(updated.status).toBe(200);
    if (updated.status !== 200) return;
    expect(updated.body.client.name).toBe("Admin Edited");
  });

  it("lets a member create a client", async () => {
    const seed = await seedTwoOrganizations(db);
    const result = await handleCreateClient(db, seed.sessionMemberA, {
      name: "New Matter Client",
    });
    expect(result.status).toBe(201);
    if (result.status !== 201) return;
    expect(result.body.client.organizationId).toBe(seed.orgA.id);
  });

  it("does not let a viewer create a client", async () => {
    const seed = await seedTwoOrganizations(db);
    const result = await handleCreateClient(db, seed.sessionViewerA, {
      name: "Should Fail",
    });
    expect(result.status).toBe(403);
  });

  it("rejects an unauthenticated client request", async () => {
    const seed = await seedTwoOrganizations(db);
    const result = await handleGetClient(db, null, seed.clientA.id);
    expect(result.status).toBe(401);
    expect(result.body).toEqual({ error: "Sign in to continue." });
    expect(responseLeaksClient(result.body, "Client Alpha")).toBe(false);
  });
});
