import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { PrismaClient } from "@prisma/client";
import { handleCreateContract } from "@/features/contracts/access";
import { getLibraryTemplate } from "@/features/templates/library";
import {
  handleInstallLibraryTemplate,
  handleGetTemplate,
  handleListTemplates,
} from "@/features/templates/access";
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

describe("library template install", () => {
  it("is org-scoped, requires templates:write, and is idempotent", async () => {
    const seed = await seedTwoOrganizations(db);
    const sessionOwnerA = { ...seed.sessionOwnerA, organizationName: "Northwind" };
    const sessionViewerA = { ...seed.sessionViewerA, organizationName: "Northwind" };
    const sessionOwnerB = { ...seed.sessionOwnerB, organizationName: "Contoso" };

    const denied = await handleInstallLibraryTemplate(db, sessionViewerA, { sourceKey: "consulting" });
    expect(denied.status).toBe(403);

    const first = await handleInstallLibraryTemplate(db, sessionOwnerA, { sourceKey: "consulting" });
    expect(first.status).toBe(201);
    if (first.status !== 201) return;
    const templateId = first.body.template.templateId;
    const original = await db.template.findFirst({
      where: { id: templateId, organizationId: seed.orgA.id },
    });
    expect(original?.sourceKey).toBe("consulting");
    expect(original?.status).toBe("PUBLISHED");

    await db.template.update({
      where: { id: templateId },
      data: { name: "Customized consulting copy" },
    });

    const second = await handleInstallLibraryTemplate(db, sessionOwnerA, { sourceKey: "consulting" });
    expect(second.status).toBe(200);
    if (second.status !== 200) return;
    expect(second.body.template.templateId).toBe(templateId);
    const still = await db.template.findUnique({ where: { id: templateId } });
    expect(still?.name).toBe("Customized consulting copy");

    const otherOrg = await handleInstallLibraryTemplate(db, sessionOwnerB, { sourceKey: "consulting" });
    expect(otherOrg.status).toBe(201);
    if (otherOrg.status !== 201) return;
    expect(otherOrg.body.template.templateId).not.toBe(templateId);

    const leaked = await handleGetTemplate(db, sessionOwnerA, otherOrg.body.template.templateId);
    expect(leaked.status).toBe(404);

    const listed = await handleListTemplates(db, sessionOwnerA, {});
    expect(listed.status).toBe(200);
    if (listed.status !== 200) return;
    expect(listed.body.items).toHaveLength(1);
    expect(listed.body.items[0]?.id).toBe(templateId);
  });

  it("snapshots services table and custom clauses into the contract body without re-reading the catalog", async () => {
    const seed = await seedTwoOrganizations(db);
    const session = { ...seed.sessionOwnerA, organizationName: "Northwind" };
    const installed = await handleInstallLibraryTemplate(db, session, { sourceKey: "web-development" });
    expect(installed.status).toBe(201);
    if (installed.status !== 201) return;

    const catalogBody = getLibraryTemplate("web-development").body;
    const created = await handleCreateContract(db, session, {
      title: "Site rebuild",
      clientId: seed.clientA.id,
      templateId: installed.body.template.templateId,
      templateVersion: installed.body.template.templateVersion,
      customVariables: {
        "services.table":
          "| Service | Description | Quantity | Rate | Total |\n| --- | --- | ---: | ---: | ---: |\n| Design | Homepage | 1 | $4,000.00 | $4,000.00 |",
        duration: "12 weeks",
        jurisdiction: "Massachusetts",
      },
      customClauses: [{ title: "Staging access", body: "Client will provide staging credentials within 3 days." }],
    });
    expect(created.status).toBe(201);
    if (created.status !== 201) return;

    const version = await db.contractVersion.findFirst({
      where: { contractId: created.body.contract.id, version: 1 },
    });
    expect(version?.body).toContain("| Design | Homepage | 1 | $4,000.00 | $4,000.00 |");
    expect(version?.body).toContain("## Staging access");
    expect(version?.body).toContain("Client will provide staging credentials within 3 days.");
    expect(version?.body).toContain("Northwind");
    expect(version?.templateVersion).toBe(1);

    await db.template.update({
      where: { id: installed.body.template.templateId },
      data: { body: "CATALOG REWRITE MUST NOT LEAK" },
    });
    const still = await db.contractVersion.findFirst({
      where: { contractId: created.body.contract.id, version: 1 },
    });
    expect(still?.body).toBe(version?.body);
    expect(still?.body).not.toContain("CATALOG REWRITE MUST NOT LEAK");
    expect(catalogBody).not.toContain("CATALOG REWRITE MUST NOT LEAK");
  });

  it("stores instance clause selection so a required template clause can be omitted without mutating the template", async () => {
    const seed = await seedTwoOrganizations(db);
    const session = { ...seed.sessionOwnerA, organizationName: "Northwind" };
    const installed = await handleInstallLibraryTemplate(db, session, { sourceKey: "software-development" });
    expect(installed.status).toBe(201);
    if (installed.status !== 201) return;

    const created = await handleCreateContract(db, session, {
      title: "Rahat Zone POS rental",
      clientId: seed.clientA.id,
      templateId: installed.body.template.templateId,
      templateVersion: installed.body.template.templateVersion,
      builderSnapshot: {
        version: 1,
        mode: "template",
        preamble: "",
        extraParties: [],
        customVariables: { jurisdiction: "Pakistan" },
        clauses: [
          {
            id: "parties",
            source: "body",
            key: "body.parties",
            title: "Parties",
            body: "Provider {{company.name}} and Client {{client.name}}.",
            enabled: true,
          },
          {
            id: "services",
            source: "template",
            key: "services",
            title: "Services",
            body: "Development services must not appear.",
            enabled: false,
          },
          {
            id: "ownership",
            source: "custom",
            key: "ownership",
            title: "Monthly lifetime subscription",
            body: "Payment of the monthly fee does not transfer ownership.",
            enabled: true,
          },
        ],
      },
    });
    expect(created.status).toBe(201);
    if (created.status !== 201) return;

    const version = await db.contractVersion.findFirst({
      where: { contractId: created.body.contract.id, version: 1 },
    });
    expect(version?.body).toContain("Monthly lifetime subscription");
    expect(version?.body).not.toContain("Development services must not appear.");
    expect(version?.builderJson).toContain("Monthly lifetime subscription");

    const template = await db.template.findFirst({
      where: { id: installed.body.template.templateId },
      include: { clauses: true },
    });
    expect(template?.clauses.some((clause) => clause.key === "services")).toBe(true);
  });

  it("rejects unknown library keys", async () => {
    const seed = await seedTwoOrganizations(db);
    const result = await handleInstallLibraryTemplate(db, { ...seed.sessionOwnerA, organizationName: "Northwind" }, {
      sourceKey: "not-a-template",
    });
    expect(result.status).toBe(400);
  });
});
