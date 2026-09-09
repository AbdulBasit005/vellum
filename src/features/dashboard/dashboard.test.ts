import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { PrismaClient } from "@prisma/client";
import { getDashboardSnapshot } from "@/features/dashboard/service";
import { monthBoundsUtc } from "@/features/dashboard/windows";
import { writeAuditLog } from "@/server/audit";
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

const NOW = new Date("2026-08-24T12:00:00.000Z");

describe("dashboard windows", () => {
  it("returns UTC month bounds", () => {
    const bounds = monthBoundsUtc(NOW);
    expect(bounds.start.toISOString()).toBe("2026-08-01T00:00:00.000Z");
    expect(bounds.end.toISOString()).toBe("2026-09-01T00:00:00.000Z");
  });
});

describe("dashboard snapshot", () => {
  it("is empty for a new organization", async () => {
    const seed = await seedTwoOrganizations(db);
    const snapshot = await getDashboardSnapshot(db, {
      organizationId: seed.orgA.id,
      role: "OWNER",
      now: NOW,
    });
    expect(snapshot.empty).toBe(true);
    expect(snapshot.metrics.find((metric) => metric.key === "clients")?.value).toBe(1);
  });

  it("aggregates live records and ignores the other organization", async () => {
    const seed = await seedTwoOrganizations(db);

    await db.contract.create({
      data: {
        organizationId: seed.orgA.id,
        clientId: seed.clientA.id,
        title: "Draft MSA",
        status: "DRAFT",
      },
    });
    const active = await db.contract.create({
      data: {
        organizationId: seed.orgA.id,
        clientId: seed.clientA.id,
        title: "Active SOW",
        status: "ACTIVE",
        endDate: new Date("2026-08-28T00:00:00.000Z"),
      },
    });
    await db.signingRequest.create({
      data: {
        organizationId: seed.orgA.id,
        contractId: active.id,
        issuedVersion: 1,
        tokenHash: "token-a-1",
        signerName: "Ada",
        signerEmail: "ada@example.com",
        status: "SENT",
        expiresAt: new Date("2026-09-01T00:00:00.000Z"),
      },
    });
    await db.signingRequest.create({
      data: {
        organizationId: seed.orgA.id,
        contractId: active.id,
        issuedVersion: 1,
        tokenHash: "token-a-2",
        signerName: "Ben",
        signerEmail: "ben@example.com",
        status: "VIEWED",
        expiresAt: new Date("2026-09-01T00:00:00.000Z"),
      },
    });

    await db.invoice.create({
      data: {
        organizationId: seed.orgA.id,
        clientId: seed.clientA.id,
        number: "INV-2026-0001",
        status: "ISSUED",
        totalCents: 10_000,
        issuedAt: new Date("2026-08-10T00:00:00.000Z"),
        dueAt: new Date("2026-08-01T00:00:00.000Z"),
      },
    });
    const openInvoice = await db.invoice.create({
      data: {
        organizationId: seed.orgA.id,
        clientId: seed.clientA.id,
        number: "INV-2026-0002",
        status: "PARTIALLY_PAID",
        totalCents: 20_000,
        paidCents: 5_000,
        issuedAt: new Date("2026-08-12T00:00:00.000Z"),
        dueAt: new Date("2026-09-15T00:00:00.000Z"),
      },
    });
    await db.invoice.create({
      data: {
        organizationId: seed.orgA.id,
        clientId: seed.clientA.id,
        number: "INV-2026-0003",
        status: "PAID",
        totalCents: 8_000,
        paidCents: 8_000,
        issuedAt: new Date("2026-08-02T00:00:00.000Z"),
      },
    });
    await db.payment.create({
      data: {
        organizationId: seed.orgA.id,
        invoiceId: openInvoice.id,
        clientId: seed.clientA.id,
        number: "PAY-2026-0001",
        status: "RECORDED",
        amountCents: 5_000,
        currency: "USD",
        method: "BANK_TRANSFER",
        receivedAt: new Date("2026-08-20T00:00:00.000Z"),
        recordedById: seed.ownerA.id,
        organizationName: "Northwind",
        clientName: "Client Alpha",
        invoiceNumber: "INV-2026-0002",
        invoiceTotalCents: 20_000,
        invoiceVersion: 1,
        recordedByName: "Owner A",
        balanceAfterCents: 15_000,
      },
    });

    await db.invoice.create({
      data: {
        organizationId: seed.orgB.id,
        clientId: seed.clientB.id,
        number: "INV-SECRET-1",
        status: "ISSUED",
        totalCents: 99_999,
        issuedAt: new Date("2026-08-10T00:00:00.000Z"),
        dueAt: new Date("2026-08-01T00:00:00.000Z"),
      },
    });
    await writeAuditLog(
      {
        organizationId: seed.orgA.id,
        actorUserId: seed.ownerA.id,
        action: "invoice.issued",
        entityType: "invoice",
        entityId: openInvoice.id,
        metadata: { number: "INV-2026-0002" },
      },
      db,
    );
    await writeAuditLog(
      {
        organizationId: seed.orgB.id,
        actorUserId: seed.ownerB.id,
        action: "invoice.issued",
        entityType: "invoice",
        entityId: "secret",
        metadata: { number: "INV-SECRET-1" },
      },
      db,
    );

    const snapshot = await getDashboardSnapshot(db, {
      organizationId: seed.orgA.id,
      role: "OWNER",
      now: NOW,
    });

    expect(snapshot.empty).toBe(false);
    expect(metric(snapshot, "clients")).toBe(1);
    expect(metric(snapshot, "active-contracts")).toBe(1);
    expect(metric(snapshot, "awaiting-signature")).toBe(1);
    expect(metric(snapshot, "expiring-soon")).toBe(1);
    expect(metric(snapshot, "outstanding-invoices")).toBe(2);
    expect(metric(snapshot, "overdue-invoices")).toBe(1);
    expect(snapshot.moneyByCurrency).toEqual([
      {
        currency: "USD",
        earnedThisMonthCents: 5_000,
        outstandingCents: 25_000,
        invoicedThisMonthCents: 38_000,
      },
    ]);
    expect(snapshot.attention.some((item) => item.key === "overdue")).toBe(true);
    expect(snapshot.recentActivity.some((item) => item.headline.includes("SECRET"))).toBe(false);
    expect(snapshot.recentActivity.some((item) => item.entityId === "secret")).toBe(false);
  });

  it("keeps USD and PKR money separate with no conversion", async () => {
    const seed = await seedTwoOrganizations(db);
    const usdInvoice = await db.invoice.create({
      data: {
        organizationId: seed.orgA.id,
        clientId: seed.clientA.id,
        number: "INV-USD-1",
        status: "PARTIALLY_PAID",
        currency: "USD",
        totalCents: 10_000,
        paidCents: 4_000,
        issuedAt: new Date("2026-08-10T00:00:00.000Z"),
        dueAt: new Date("2026-09-15T00:00:00.000Z"),
      },
    });
    const pkrInvoice = await db.invoice.create({
      data: {
        organizationId: seed.orgA.id,
        clientId: seed.clientA.id,
        number: "INV-PKR-1",
        status: "ISSUED",
        currency: "PKR",
        totalCents: 50_000_00,
        paidCents: 0,
        issuedAt: new Date("2026-08-11T00:00:00.000Z"),
        dueAt: new Date("2026-09-20T00:00:00.000Z"),
      },
    });
    await db.payment.create({
      data: {
        organizationId: seed.orgA.id,
        invoiceId: usdInvoice.id,
        clientId: seed.clientA.id,
        number: "PAY-USD-1",
        status: "RECORDED",
        amountCents: 4_000,
        currency: "USD",
        method: "BANK_TRANSFER",
        receivedAt: new Date("2026-08-20T00:00:00.000Z"),
        recordedById: seed.ownerA.id,
        organizationName: "Northwind",
        clientName: "Client Alpha",
        invoiceNumber: "INV-USD-1",
        invoiceTotalCents: 10_000,
        invoiceVersion: 1,
        recordedByName: "Owner A",
        balanceAfterCents: 6_000,
      },
    });
    await db.payment.create({
      data: {
        organizationId: seed.orgA.id,
        invoiceId: pkrInvoice.id,
        clientId: seed.clientA.id,
        number: "PAY-PKR-1",
        status: "RECORDED",
        amountCents: 10_000_00,
        currency: "PKR",
        method: "BANK_TRANSFER",
        receivedAt: new Date("2026-08-21T00:00:00.000Z"),
        recordedById: seed.ownerA.id,
        organizationName: "Northwind",
        clientName: "Client Alpha",
        invoiceNumber: "INV-PKR-1",
        invoiceTotalCents: 50_000_00,
        invoiceVersion: 1,
        recordedByName: "Owner A",
        balanceAfterCents: 40_000_00,
      },
    });
    await db.invoice.update({
      where: { id: pkrInvoice.id },
      data: { status: "PARTIALLY_PAID", paidCents: 10_000_00 },
    });

    const snapshot = await getDashboardSnapshot(db, {
      organizationId: seed.orgA.id,
      role: "OWNER",
      now: NOW,
    });

    expect(snapshot.moneyByCurrency).toEqual([
      {
        currency: "USD",
        earnedThisMonthCents: 4_000,
        outstandingCents: 6_000,
        invoicedThisMonthCents: 10_000,
      },
      {
        currency: "PKR",
        earnedThisMonthCents: 10_000_00,
        outstandingCents: 40_000_00,
        invoicedThisMonthCents: 50_000_00,
      },
    ]);
  });

  it("hides activity from members without audit:read", async () => {
    const seed = await seedTwoOrganizations(db);
    await writeAuditLog(
      {
        organizationId: seed.orgA.id,
        actorUserId: seed.ownerA.id,
        action: "client.created",
        entityType: "client",
        entityId: seed.clientA.id,
        metadata: { name: "Client Alpha" },
      },
      db,
    );

    const member = await getDashboardSnapshot(db, {
      organizationId: seed.orgA.id,
      role: "MEMBER",
      now: NOW,
    });
    expect(member.canReadActivity).toBe(false);
    expect(member.recentActivity).toEqual([]);

    const viewer = await getDashboardSnapshot(db, {
      organizationId: seed.orgA.id,
      role: "VIEWER",
      now: NOW,
    });
    expect(viewer.canReadActivity).toBe(true);
    expect(viewer.recentActivity.length).toBeGreaterThan(0);
  });
});

function metric(
  snapshot: Awaited<ReturnType<typeof getDashboardSnapshot>>,
  key: string,
) {
  return snapshot.metrics.find((item) => item.key === key)?.value;
}
