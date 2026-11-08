import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { PrismaClient } from "@prisma/client";
import {
  handleCreateContract,
  handleGetContract,
  handleIssueContract,
  handleListContracts,
  handleReviseContract,
  handleUpdateContract,
  responseLeaksContract,
} from "@/features/contracts/access";
import { getContractForOrg } from "@/features/contracts/service";
import { snapshotFromTemplate } from "@/features/contracts/builder";
import { createPublishedTemplateFromBuilder, getPublishedTemplateForOrg } from "@/features/templates/service";
import { createTestDb, resetDb, seedTwoOrganizations } from "@/test/client-harness";

const SECRET = "Contract Bravo Secret";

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

async function seedContracts() {
  const seed = await seedTwoOrganizations(db);
  const contractA = await db.contract.create({
    data: {
      organizationId: seed.orgA.id,
      clientId: seed.clientA.id,
      title: "Alpha Retainer",
      status: "DRAFT",
      currentVersion: 1,
      currency: "USD",
    },
  });
  await db.contractVersion.create({
    data: {
      organizationId: seed.orgA.id,
      contractId: contractA.id,
      version: 1,
      title: "Alpha Retainer",
      body: "",
      clientName: "Client Alpha",
      organizationName: "Northwind",
    },
  });

  const contractB = await db.contract.create({
    data: {
      organizationId: seed.orgB.id,
      clientId: seed.clientB.id,
      title: SECRET,
      description: "SECRET_CONTRACT_ORG_B",
      status: "DRAFT",
      currentVersion: 1,
      currency: "USD",
    },
  });
  await db.contractVersion.create({
    data: {
      organizationId: seed.orgB.id,
      contractId: contractB.id,
      version: 1,
      title: SECRET,
      body: "SECRET_BODY_ORG_B",
      clientName: "Client Bravo Secret",
      organizationName: "Contoso",
    },
  });

  return {
    ...seed,
    contractA,
    contractB,
    sessionOwnerA: { ...seed.sessionOwnerA, organizationName: "Northwind" },
    sessionAdminA: { ...seed.sessionAdminA, organizationName: "Northwind" },
    sessionViewerA: { ...seed.sessionViewerA, organizationName: "Northwind" },
    sessionMemberA: { ...seed.sessionMemberA, organizationName: "Northwind" },
    sessionOwnerB: { ...seed.sessionOwnerB, organizationName: "Contoso" },
  };
}

describe("contract tenant isolation", () => {
  it("lets Organization A read its own contract", async () => {
    const seed = await seedContracts();
    const result = await handleGetContract(db, seed.sessionOwnerA, seed.contractA.id);
    expect(result.status).toBe(200);
    if (result.status !== 200) return;
    expect(result.body.contract.title).toBe("Alpha Retainer");
    expect(result.body.contract.organizationId).toBe(seed.orgA.id);
  });

  it("does not let Organization A read Organization B's contract", async () => {
    const seed = await seedContracts();
    const result = await handleGetContract(db, seed.sessionOwnerA, seed.contractB.id);
    expect(result.status).toBe(404);
    expect(result.body).toEqual({ error: "Contract not found." });
    expect(responseLeaksContract(result.body, SECRET)).toBe(false);
    expect(responseLeaksContract(result.body, "SECRET_CONTRACT_ORG_B")).toBe(false);
    expect(responseLeaksContract(result.body, "SECRET_BODY_ORG_B")).toBe(false);
  });

  it("never includes Organization B contracts in Organization A list results", async () => {
    const seed = await seedContracts();
    const result = await handleListContracts(db, seed.sessionOwnerA, { q: "Bravo" });
    expect(result.status).toBe(200);
    if (result.status !== 200) return;
    expect(result.body.items).toHaveLength(0);
    expect(responseLeaksContract(result.body, SECRET)).toBe(false);
  });

  it("cannot attach Organization B's client when creating", async () => {
    const seed = await seedContracts();
    const result = await handleCreateContract(db, seed.sessionOwnerA, {
      title: "Planted",
      clientId: seed.clientB.id,
      organizationId: seed.orgB.id,
    });
    expect(result.status).toBe(404);
    expect(responseLeaksContract(result.body, "Client Bravo Secret")).toBe(false);
  });

  it("does not mutate Organization B when Organization A edits that contract", async () => {
    const seed = await seedContracts();
    const result = await handleUpdateContract(db, seed.sessionOwnerA, seed.contractB.id, {
      title: "Hijacked",
      clientId: seed.clientA.id,
    });
    expect(result.status).toBe(404);

    const stillB = await db.contract.findUnique({ where: { id: seed.contractB.id } });
    expect(stillB?.title).toBe(SECRET);
  });
});

describe("contract permissions and lifecycle", () => {
  it("lets a viewer read and blocks writes", async () => {
    const seed = await seedContracts();
    const read = await handleGetContract(db, seed.sessionViewerA, seed.contractA.id);
    expect(read.status).toBe(200);

    const write = await handleUpdateContract(db, seed.sessionViewerA, seed.contractA.id, {
      title: "Should Fail",
      clientId: seed.clientA.id,
    });
    expect(write.status).toBe(403);
  });

  it("lets a member create a contract for a client in their organization", async () => {
    const seed = await seedContracts();
    const result = await handleCreateContract(db, seed.sessionMemberA, {
      title: "New Engagement",
      clientId: seed.clientA.id,
      value: "1500.00",
    });
    expect(result.status).toBe(201);
    if (result.status !== 201) return;
    expect(result.body.contract.organizationId).toBe(seed.orgA.id);
    expect(result.body.contract.valueCents).toBe(150000);
  });

  it("lets an admin issue a draft and freezes that version", async () => {
    const seed = await seedContracts();
    const issued = await handleIssueContract(db, seed.sessionAdminA, seed.contractA.id);
    expect(issued.status).toBe(200);
    if (issued.status !== 200) return;
    expect(issued.body.contract.status).toBe("ACTIVE");

    const version = await db.contractVersion.findFirst({
      where: { contractId: seed.contractA.id, version: 1 },
    });
    expect(version?.isImmutable).toBe(true);

    const edit = await handleUpdateContract(db, seed.sessionAdminA, seed.contractA.id, {
      title: "Should Fail",
      clientId: seed.clientA.id,
    });
    expect(edit.status).toBe(409);
    const unchanged = await db.contract.findUnique({ where: { id: seed.contractA.id } });
    expect(unchanged?.title).toBe("Alpha Retainer");
  });

  it("creates an immutable previous version when revising", async () => {
    const seed = await seedContracts();
    await handleIssueContract(db, seed.sessionOwnerA, seed.contractA.id);
    const revised = await handleReviseContract(db, seed.sessionOwnerA, seed.contractA.id);
    expect(revised.status).toBe(200);
    if (revised.status !== 200) return;
    expect(revised.body.contract.status).toBe("DRAFT");
    expect(revised.body.contract.currentVersion).toBe(2);

    const versions = await db.contractVersion.findMany({
      where: { contractId: seed.contractA.id },
      orderBy: { version: "asc" },
    });
    expect(versions).toHaveLength(2);
    expect(versions[0]?.isImmutable).toBe(true);
    expect(versions[1]?.isImmutable).toBe(false);

    const afterEdit = await handleUpdateContract(db, seed.sessionOwnerA, seed.contractA.id, {
      title: "Alpha Retainer v2",
      clientId: seed.clientA.id,
    });
    expect(afterEdit.status).toBe(200);

    const v1 = await db.contractVersion.findFirst({
      where: { contractId: seed.contractA.id, version: 1 },
    });
    expect(v1?.title).toBe("Alpha Retainer");
  });

  it("rejects an unauthenticated request", async () => {
    const seed = await seedContracts();
    const result = await handleGetContract(db, null, seed.contractA.id);
    expect(result.status).toBe(401);
    expect(responseLeaksContract(result.body, "Alpha Retainer")).toBe(false);
  });

  it("does not find a contract after it is scoped to another organization", async () => {
    const seed = await seedContracts();
    const leaked = await getContractForOrg(db, {
      organizationId: seed.orgA.id,
      contractId: seed.contractB.id,
    });
    expect(leaked).toBeNull();
  });

  it("creates a custom contract from a builder snapshot without a template", async () => {
    const seed = await seedContracts();
    const created = await handleCreateContract(db, seed.sessionOwnerA, {
      title: "POS Software Rental Agreement",
      clientId: seed.clientA.id,
      builderSnapshot: {
        version: 1,
        mode: "custom",
        preamble: "",
        extraParties: [],
        customVariables: {},
        clauses: [
          {
            id: "parties",
            source: "custom",
            key: "parties",
            title: "Parties",
            body: "{{company.name}} and {{client.name}} agree to this rental.",
            enabled: true,
          },
          {
            id: "fees",
            source: "custom",
            key: "fees",
            title: "Subscription fee",
            body: "The monthly fee is {{contract.value}}.",
            enabled: true,
          },
        ],
      },
    });
    expect(created.status).toBe(201);
    if (created.status !== 201) return;
    expect(created.body.contract.templateId).toBeFalsy();
    const version = await db.contractVersion.findFirst({
      where: { contractId: created.body.contract.id, version: 1 },
    });
    expect(version?.body).toContain("Northwind");
    expect(version?.body).toContain("Subscription fee");
    expect(version?.templateVersion).toBeNull();
    expect(version?.builderJson).toContain("Subscription fee");
  });

  it("saves a custom draft with unresolved fields and rejects issuing until they are filled", async () => {
    const seed = await seedContracts();
    const created = await handleCreateContract(db, seed.sessionOwnerA, {
      title: "Incomplete rental",
      clientId: seed.clientA.id,
      builderSnapshot: {
        version: 1,
        mode: "custom",
        preamble: "",
        extraParties: [],
        customVariables: {},
        clauses: [
          {
            id: "fees",
            source: "custom",
            key: "fees",
            title: "Fees",
            body: "The fee is {{monthly_fee}}.",
            enabled: true,
          },
        ],
      },
    });
    expect(created.status).toBe(201);
    if (created.status !== 201) return;

    const draftVersion = await db.contractVersion.findFirst({
      where: { contractId: created.body.contract.id, version: 1 },
    });
    expect(draftVersion?.body).toContain("{{monthly_fee}}");

    const issued = await handleIssueContract(db, seed.sessionOwnerA, created.body.contract.id);
    expect(issued.status).toBe(409);

    const updated = await handleUpdateContract(db, seed.sessionOwnerA, created.body.contract.id, {
      title: "Incomplete rental",
      clientId: seed.clientA.id,
      customVariables: { monthly_fee: "PKR 25,000" },
      builderSnapshot: {
        version: 1,
        mode: "custom",
        preamble: "",
        extraParties: [],
        customVariables: { monthly_fee: "PKR 25,000" },
        clauses: [
          {
            id: "fees",
            source: "custom",
            key: "fees",
            title: "Fees",
            body: "The fee is {{monthly_fee}}.",
            enabled: true,
          },
        ],
      },
    });
    expect(updated.status).toBe(200);

    const issuedOk = await handleIssueContract(db, seed.sessionOwnerA, created.body.contract.id);
    expect(issuedOk.status).toBe(200);
    const after = await db.contractVersion.findFirst({
      where: { contractId: created.body.contract.id, version: 1 },
    });
    expect(after?.body).toContain("PKR 25,000");
    expect(after?.body).not.toContain("{{monthly_fee}}");
  });

  it("rejects issuing a legacy draft with unresolved fields", async () => {
    const seed = await seedContracts();
    await db.contractVersion.updateMany({
      where: { contractId: seed.contractA.id },
      data: { body: "The fee is {{mystery_fee}}." },
    });
    const issued = await handleIssueContract(db, seed.sessionOwnerA, seed.contractA.id);
    expect(issued.status).toBe(409);
  });

  it("saves a custom builder as a template and later contracts can still disable clauses", async () => {
    const seed = await seedContracts();
    const saved = await createPublishedTemplateFromBuilder(db, {
      organizationId: seed.orgA.id,
      actorUserId: seed.ownerA.id,
      name: "POS Software Rental Agreement",
      snapshot: {
        version: 1,
        mode: "custom",
        preamble: "",
        extraParties: [],
        customVariables: {},
        clauses: [
          {
            id: "parties",
            source: "custom",
            key: "parties",
            title: "Parties",
            body: "{{company.name}} and {{client.name}}.",
            enabled: true,
          },
          {
            id: "dev",
            source: "custom",
            key: "development",
            title: "Development services",
            body: "The Provider will write custom software.",
            enabled: true,
          },
          {
            id: "fee",
            source: "custom",
            key: "subscription",
            title: "Subscription fee",
            body: "The Client pays a monthly fee.",
            enabled: true,
          },
        ],
      },
    });

    const listed = await db.template.findFirst({
      where: { id: saved.templateId, organizationId: seed.orgA.id },
    });
    expect(listed?.category).toBe("Custom");
    expect(listed?.status).toBe("PUBLISHED");

    const published = await getPublishedTemplateForOrg(db, {
      organizationId: seed.orgA.id,
      templateId: saved.templateId,
      version: saved.templateVersion,
    });
    expect(published).toBeTruthy();
    if (!published) return;

    const snapshot = snapshotFromTemplate({
      body: published.publishedVersion.body,
      clauses: published.publishedVersion.clauses,
    });
    expect(snapshot.clauses.map((clause) => clause.title)).toEqual([
      "Parties",
      "Development services",
      "Subscription fee",
    ]);
    const development = snapshot.clauses.find((clause) => clause.title === "Development services");
    if (development) development.enabled = false;

    const created = await handleCreateContract(db, seed.sessionOwnerA, {
      title: "Rahat Zone POS",
      clientId: seed.clientA.id,
      templateId: saved.templateId,
      templateVersion: saved.templateVersion,
      builderSnapshot: snapshot,
    });
    expect(created.status).toBe(201);
    if (created.status !== 201) return;

    const version = await db.contractVersion.findFirst({
      where: { contractId: created.body.contract.id, version: 1 },
    });
    expect(version?.body).toContain("Subscription fee");
    expect(version?.body).not.toContain("The Provider will write custom software.");

    const master = await db.templateClause.findMany({
      where: { templateId: saved.templateId, organizationId: seed.orgA.id },
    });
    expect(master.some((clause) => clause.title === "Development services")).toBe(true);
  });
});
