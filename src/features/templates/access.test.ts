import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { PrismaClient } from "@prisma/client";
import {
  handleAddTemplateVariable,
  handleCreateTemplate,
  handleGetTemplate,
  handleListTemplates,
  handlePublishTemplate,
  handleReviseTemplate,
  handleUpdateTemplate,
  responseLeaksTemplate,
} from "@/features/templates/access";
import { handleCreateContract } from "@/features/contracts/access";
import { createTemplate } from "@/features/templates/service";
import { createTestDb, resetDb, seedTwoOrganizations } from "@/test/client-harness";

const SECRET = "Template Bravo Secret";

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

async function seedTemplates() {
  const seed = await seedTwoOrganizations(db);
  const templateA = await createTemplate(db, {
    organizationId: seed.orgA.id,
    actorUserId: seed.ownerA.id,
    data: {
      name: "Alpha MSA",
      body: "Agreement between {{company.name}} and {{client.name}}.",
    },
  });
  const templateB = await db.template.create({
    data: {
      organizationId: seed.orgB.id,
      name: SECRET,
      body: "SECRET_TEMPLATE_BODY",
      status: "PUBLISHED",
      isPublished: true,
    },
  });
  await db.templateVersion.create({
    data: {
      organizationId: seed.orgB.id,
      templateId: templateB.id,
      version: 1,
      name: SECRET,
      body: "SECRET_TEMPLATE_BODY",
      isImmutable: true,
    },
  });

  return {
    ...seed,
    templateA,
    templateB,
    sessionOwnerA: { ...seed.sessionOwnerA, organizationName: "Northwind" },
    sessionViewerA: { ...seed.sessionViewerA, organizationName: "Northwind" },
    sessionMemberA: { ...seed.sessionMemberA, organizationName: "Northwind" },
  };
}

describe("template tenant isolation", () => {
  it("does not let Organization A read Organization B's template", async () => {
    const seed = await seedTemplates();
    const result = await handleGetTemplate(db, seed.sessionOwnerA, seed.templateB.id);
    expect(result.status).toBe(404);
    expect(result.body).toEqual({ error: "Template not found." });
    expect(responseLeaksTemplate(result.body, SECRET)).toBe(false);
    expect(responseLeaksTemplate(result.body, "SECRET_TEMPLATE_BODY")).toBe(false);
  });

  it("never lists Organization B templates for Organization A", async () => {
    const seed = await seedTemplates();
    const result = await handleListTemplates(db, seed.sessionOwnerA, { q: "Bravo" });
    expect(result.status).toBe(200);
    if (result.status !== 200) return;
    expect(result.body.items).toHaveLength(0);
    expect(responseLeaksTemplate(result.body, SECRET)).toBe(false);
  });
});

describe("template permissions and contract snapshot", () => {
  it("lets a viewer read and blocks writes", async () => {
    const seed = await seedTemplates();
    const read = await handleGetTemplate(db, seed.sessionViewerA, seed.templateA.id);
    expect(read.status).toBe(200);
    const write = await handleUpdateTemplate(db, seed.sessionViewerA, seed.templateA.id, {
      name: "Should Fail",
    });
    expect(write.status).toBe(403);
    const variable = await handleAddTemplateVariable(db, seed.sessionViewerA, seed.templateA.id, {
      key: "retainer",
      label: "Retainer",
      source: "CUSTOM",
    });
    expect(variable.status).toBe(403);
  });

  it("rejects edits after publish until a new version is created", async () => {
    const seed = await seedTemplates();
    const published = await handlePublishTemplate(db, seed.sessionOwnerA, seed.templateA.id);
    expect(published.status).toBe(200);
    const edit = await handleUpdateTemplate(db, seed.sessionOwnerA, seed.templateA.id, {
      name: "Alpha MSA",
      body: "Should not write",
    });
    expect(edit.status).toBe(409);
  });

  it("does not mutate a contract when the template is later revised", async () => {
    const seed = await seedTemplates();
    await handlePublishTemplate(db, seed.sessionOwnerA, seed.templateA.id);

    const created = await handleCreateContract(db, seed.sessionMemberA, {
      title: "From template v1",
      clientId: seed.clientA.id,
      templateId: seed.templateA.id,
    });
    expect(created.status).toBe(201);
    if (created.status !== 201) return;
    const contractId = created.body.contract.id;
    const original = await db.contractVersion.findFirst({ where: { contractId, version: 1 } });
    expect(original?.body).toContain("Northwind");
    expect(original?.body).toContain("Client Alpha");
    expect(original?.templateVersion).toBe(1);

    await handleReviseTemplate(db, seed.sessionOwnerA, seed.templateA.id);
    await handleUpdateTemplate(db, seed.sessionOwnerA, seed.templateA.id, {
      name: "Alpha MSA",
      body: "REVISED TEMPLATE BODY MUST NOT LEAK INTO OLD CONTRACTS",
    });

    const still = await db.contractVersion.findFirst({ where: { contractId, version: 1 } });
    expect(still?.body).toBe(original?.body);
    expect(still?.templateVersion).toBe(1);
    expect(still?.body).not.toContain("REVISED TEMPLATE BODY");

    const template = await db.template.findUnique({ where: { id: seed.templateA.id } });
    expect(template?.currentVersion).toBe(2);
    expect(template?.status).toBe("DRAFT");
  });

  it("creates new contracts from the last published version while a draft revision is open", async () => {
    const seed = await seedTemplates();
    await handlePublishTemplate(db, seed.sessionOwnerA, seed.templateA.id);
    await handleReviseTemplate(db, seed.sessionOwnerA, seed.templateA.id);
    await handleUpdateTemplate(db, seed.sessionOwnerA, seed.templateA.id, {
      name: "Alpha MSA",
      body: "DRAFT V2 BODY",
    });

    const created = await handleCreateContract(db, seed.sessionMemberA, {
      title: "Still v1",
      clientId: seed.clientA.id,
      templateId: seed.templateA.id,
    });
    expect(created.status).toBe(201);
    if (created.status !== 201) return;
    const snapshot = await db.contractVersion.findFirst({
      where: { contractId: created.body.contract.id, version: 1 },
    });
    expect(snapshot?.templateVersion).toBe(1);
    expect(snapshot?.body).toContain("Northwind");
    expect(snapshot?.body).not.toContain("DRAFT V2 BODY");
  });

  it("pins an older published version even after a newer version is published", async () => {
    const seed = await seedTemplates();
    await handlePublishTemplate(db, seed.sessionOwnerA, seed.templateA.id);
    await handleReviseTemplate(db, seed.sessionOwnerA, seed.templateA.id);
    await handleUpdateTemplate(db, seed.sessionOwnerA, seed.templateA.id, {
      name: "Alpha MSA",
      body: "PUBLISHED V2 BODY {{client.name}}",
    });
    await handlePublishTemplate(db, seed.sessionOwnerA, seed.templateA.id);

    const latest = await handleCreateContract(db, seed.sessionMemberA, {
      title: "Latest snapshot",
      clientId: seed.clientA.id,
      templateId: seed.templateA.id,
    });
    expect(latest.status).toBe(201);
    if (latest.status !== 201) return;
    const latestSnap = await db.contractVersion.findFirst({
      where: { contractId: latest.body.contract.id, version: 1 },
    });
    expect(latestSnap?.templateVersion).toBe(2);
    expect(latestSnap?.body).toContain("PUBLISHED V2 BODY");

    const pinned = await handleCreateContract(db, seed.sessionMemberA, {
      title: "Pinned v1",
      clientId: seed.clientA.id,
      templateId: seed.templateA.id,
      templateVersion: 1,
    });
    expect(pinned.status).toBe(201);
    if (pinned.status !== 201) return;
    const pinnedSnap = await db.contractVersion.findFirst({
      where: { contractId: pinned.body.contract.id, version: 1 },
    });
    expect(pinnedSnap?.templateVersion).toBe(1);
    expect(pinnedSnap?.body).toContain("Northwind");
    expect(pinnedSnap?.body).not.toContain("PUBLISHED V2 BODY");
  });

  it("rejects a draft template version and a missing version pin", async () => {
    const seed = await seedTemplates();
    await handlePublishTemplate(db, seed.sessionOwnerA, seed.templateA.id);
    await handleReviseTemplate(db, seed.sessionOwnerA, seed.templateA.id);

    const draftPin = await handleCreateContract(db, seed.sessionMemberA, {
      title: "Draft pin",
      clientId: seed.clientA.id,
      templateId: seed.templateA.id,
      templateVersion: 2,
    });
    expect(draftPin.status).toBe(404);

    const missing = await handleCreateContract(db, seed.sessionMemberA, {
      title: "Missing pin",
      clientId: seed.clientA.id,
      templateId: seed.templateA.id,
      templateVersion: 99,
    });
    expect(missing.status).toBe(404);
  });

  it("cannot create a contract from another organization's template", async () => {
    const seed = await seedTemplates();
    const result = await handleCreateContract(db, seed.sessionOwnerA, {
      title: "Planted",
      clientId: seed.clientA.id,
      templateId: seed.templateB.id,
    });
    expect(result.status).toBe(404);
    expect(responseLeaksTemplate(result.body, SECRET)).toBe(false);
  });

  it("cannot create a contract from an unpublished template", async () => {
    const seed = await seedTemplates();
    const result = await handleCreateContract(db, seed.sessionOwnerA, {
      title: "Too early",
      clientId: seed.clientA.id,
      templateId: seed.templateA.id,
    });
    expect(result.status).toBe(404);
  });

  it("rejects unauthenticated access", async () => {
    const seed = await seedTemplates();
    const result = await handleGetTemplate(db, null, seed.templateA.id);
    expect(result.status).toBe(401);
    const create = await handleCreateTemplate(db, null, { name: "Nope" });
    expect(create.status).toBe(401);
  });
});
