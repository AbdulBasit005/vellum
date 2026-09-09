import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { PrismaClient } from "@prisma/client";
import {
  handleCreateEmployee,
  handleCreateSalarySlip,
  handleGetEmployee,
  handleGetSalarySlip,
  handleGetSalarySlipPdf,
  handleListEmployees,
  responseLeaksEmployee,
} from "@/features/employees/access";
import { renderSalarySlipPdf } from "@/features/employees/pdf";
import { slipFromRow } from "@/features/employees/snapshot";
import { createTestDb, resetDb, seedTwoOrganizations } from "@/test/client-harness";

const SECRET = "Employee Bravo Secret";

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

describe("employee tenant isolation", () => {
  it("lets Organization A read its own employee", async () => {
    const seed = await seedTwoOrganizations(db);
    const created = await handleCreateEmployee(db, seed.sessionOwnerA, {
      name: "Employee Alpha",
      title: "Designer",
    });
    expect(created.status).toBe(201);
    if (created.status !== 201) return;

    const result = await handleGetEmployee(db, seed.sessionOwnerA, created.body.employee.id);
    expect(result.status).toBe(200);
    if (result.status !== 200) return;
    expect(result.body.employee.name).toBe("Employee Alpha");
    expect(result.body.employee.organizationId).toBe(seed.orgA.id);
  });

  it("does not let Organization A read Organization B's employee", async () => {
    const seed = await seedTwoOrganizations(db);
    const created = await handleCreateEmployee(db, seed.sessionOwnerB, {
      name: SECRET,
      email: "bravo@example.com",
    });
    expect(created.status).toBe(201);
    if (created.status !== 201) return;

    const result = await handleGetEmployee(db, seed.sessionOwnerA, created.body.employee.id);
    expect(result.status).toBe(404);
    expect(result.body).toEqual({ error: "Employee not found." });
    expect(responseLeaksEmployee(result.body, SECRET)).toBe(false);
    expect(responseLeaksEmployee(result.body, seed.orgB.id)).toBe(false);
  });

  it("never includes Organization B employees in Organization A list results", async () => {
    const seed = await seedTwoOrganizations(db);
    await handleCreateEmployee(db, seed.sessionOwnerB, { name: SECRET });

    const result = await handleListEmployees(db, seed.sessionOwnerA, { q: "Bravo" });
    expect(result.status).toBe(200);
    if (result.status !== 200) return;
    expect(result.body.items).toHaveLength(0);
    expect(responseLeaksEmployee(result.body, SECRET)).toBe(false);
  });

  it("ignores a client-supplied organizationId when creating", async () => {
    const seed = await seedTwoOrganizations(db);
    const result = await handleCreateEmployee(db, seed.sessionMemberA, {
      name: "Planted In B",
      organizationId: seed.orgB.id,
    });
    expect(result.status).toBe(201);
    if (result.status !== 201) return;
    expect(result.body.employee.organizationId).toBe(seed.orgA.id);
  });

  it("blocks viewers from creating employees", async () => {
    const seed = await seedTwoOrganizations(db);
    const result = await handleCreateEmployee(db, seed.sessionViewerA, {
      name: "Should Fail",
    });
    expect(result.status).toBe(403);
  });
});

describe("salary slips", () => {
  it("creates an immutable slip snapshot and PDF for the owning org only", async () => {
    const seed = await seedTwoOrganizations(db);
    const employee = await handleCreateEmployee(db, seed.sessionOwnerA, {
      name: "Pat Lee",
      title: "Engineer",
      baseSalaryCents: "4000.00",
      currency: "USD",
    });
    expect(employee.status).toBe(201);
    if (employee.status !== 201) return;

    const slip = await handleCreateSalarySlip(db, seed.sessionOwnerA, employee.body.employee.id, {
      periodStart: "2026-01-01",
      periodEnd: "2026-01-31",
      basicCents: "4000.00",
      allowancesCents: "200.00",
      deductionsCents: "150.00",
    });
    expect(slip.status).toBe(201);
    if (slip.status !== 201) return;
    expect(slip.body.salarySlip.grossCents).toBe(420_000);
    expect(slip.body.salarySlip.netCents).toBe(405_000);
    expect(slip.body.salarySlip.employeeName).toBe("Pat Lee");

    await db.employee.update({
      where: { id: employee.body.employee.id },
      data: { name: "Renamed After Slip" },
    });

    const loaded = await handleGetSalarySlip(db, seed.sessionOwnerA, slip.body.salarySlip.id);
    expect(loaded.status).toBe(200);
    if (loaded.status !== 200) return;
    expect(loaded.body.salarySlip.employeeName).toBe("Pat Lee");

    const foreign = await handleGetSalarySlip(db, seed.sessionOwnerB, slip.body.salarySlip.id);
    expect(foreign.status).toBe(404);
    expect(responseLeaksEmployee(foreign.body, "Pat Lee")).toBe(false);

    const pdf = await handleGetSalarySlipPdf(db, seed.sessionOwnerA, slip.body.salarySlip.id, {
      download: true,
    });
    expect(pdf.status).toBe(200);
    if (pdf.status !== 200 || !("buffer" in pdf.body)) return;
    expect(pdf.body.contentType).toBe("application/pdf");
    expect(pdf.body.buffer.length).toBeGreaterThan(500);

    const rendered = await renderSalarySlipPdf(
      slipFromRow({
        ...slip.body.salarySlip,
        notes: slip.body.salarySlip.notes,
      }),
    );
    expect(rendered.toString("latin1")).toContain("%PDF");
    expect(responseLeaksEmployee(rendered, seed.orgB.id)).toBe(false);
  });
});
