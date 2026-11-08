import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { PrismaClient } from "@prisma/client";
import { handleCreateContract, handleIssueContract } from "@/features/contracts/access";
import { handleCreateInvoice, handleIssueInvoice } from "@/features/invoices/access";
import {
  handleListNotifications,
  handleMarkNotificationsRead,
} from "@/features/notifications/access";
import { enqueueNotificationJob } from "@/features/notifications/enqueue";
import { payloadContainsSecrets, sanitizeNotificationPayload } from "@/features/notifications/payload";
import { processPendingJobs } from "@/features/notifications/process";
import { enqueueDueNotificationJobs } from "@/features/notifications/scan";
import { handleRecordPayment, handleReversePayment } from "@/features/payments/access";
import {
  handleAcceptPortal,
  handleCreateSigningRequest,
  handleDeclinePortal,
  handleResolvePortal,
} from "@/features/portal/access";
import { handleCreateInvitation } from "@/features/members/access";
import { handleCompleteSignature } from "@/features/signatures/access";
import { API_FORBIDDEN, API_UNAUTHENTICATED } from "@/server/api-auth";
import { FailingEmailProvider, MemoryEmailProvider } from "@/server/email";
import { createTestDb, resetDb, seedTwoOrganizations } from "@/test/client-harness";

const SECRET = "ORG-B-NOTIFY-SECRET";
const TOKEN_LIKE = "portal-token-SHOULD-NOT-LEAK";
const META = { ipAddress: "203.0.113.10", userAgent: "VellumNotificationTest/1.0" };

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
    taxPercent: "0",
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

function leaksSensitive(value: unknown) {
  const text = JSON.stringify(value);
  return (
    payloadContainsSecrets(value) ||
    text.includes(TOKEN_LIKE) ||
    text.includes("passwordHash") ||
    text.includes("tokenHash") ||
    /\/review\/[A-Za-z0-9_-]{20,}/.test(text)
  );
}

describe("notification payload sanitizer", () => {
  it("drops tokens, hashes, passwords, and unsafe hrefs", () => {
    const payload = sanitizeNotificationPayload({
      title: "Alpha Retainer",
      token: TOKEN_LIKE,
      password: "secret12",
      tokenHash: "abc",
      ip: "203.0.113.10",
      href: `/review/${TOKEN_LIKE}`,
      evidence: "consent-json",
    });
    expect(payload.title).toBe("Alpha Retainer");
    expect(payload.href).toBeUndefined();
    expect(leaksSensitive(payload)).toBe(false);
  });
});

describe("notification and email creation", () => {
  it("creates in-app notices and emails after a contract is issued", async () => {
    const seed = await seedTwoOrganizations(db);
    const sessionA = { ...seed.sessionOwnerA, organizationName: "Northwind" };
    const created = await handleCreateContract(db, sessionA, {
      title: "Alpha Retainer",
      clientId: seed.clientA.id,
    });
    expect(created.status).toBe(201);
    if (created.status !== 201) return;
    const issued = await handleIssueContract(db, sessionA, created.body.contract.id);
    expect(issued.status).toBe(200);

    const provider = new MemoryEmailProvider();
    await processPendingJobs(db, { provider });

    const notices = await db.notification.findMany({ where: { organizationId: seed.orgA.id } });
    expect(notices.length).toBeGreaterThan(0);
    expect(notices.every((row) => row.userId !== null)).toBe(true);
    expect(notices.some((row) => row.kind === "contract.issued")).toBe(true);
    expect(notices.some((row) => row.href === `/contracts/${created.body.contract.id}`)).toBe(true);

    const emails = await db.emailMessage.findMany({ where: { organizationId: seed.orgA.id } });
    expect(emails.some((row) => row.recipientKind === "MEMBER")).toBe(true);
    expect(emails.some((row) => row.recipientKind === "PORTAL" && row.toEmail === "alpha@northwind.test")).toBe(
      true,
    );
    expect(emails.every((row) => row.status === "SENT")).toBe(true);
    expect(provider.sent.length).toBe(emails.length);
    expect(leaksSensitive(emails)).toBe(false);
    expect(leaksSensitive(notices)).toBe(false);
  });

  it("creates invoice and payment delivery artifacts without duplicating audit writers", async () => {
    const seed = await seedTwoOrganizations(db);
    const sessionA = { ...seed.sessionOwnerA, organizationName: "Northwind", userName: "Owner A" };
    const created = await handleCreateInvoice(db, sessionA, invoiceBody(seed.clientA.id, { number: "INV-N-1" }));
    expect(created.status).toBe(201);
    if (created.status !== 201) return;
    await handleIssueInvoice(db, sessionA, created.body.invoice.id);
    const recorded = await handleRecordPayment(db, sessionA, {
      invoiceId: created.body.invoice.id,
      amount: "40.00",
      method: "BANK_TRANSFER",
      receivedAt: "2026-08-20",
    });
    expect(recorded.status).toBe(201);
    if (recorded.status !== 201) return;
    await handleReversePayment(db, sessionA, recorded.body.payment.id, {});

    const provider = new MemoryEmailProvider();
    await processPendingJobs(db, { provider });

    const kinds = (await db.notificationJob.findMany({ where: { organizationId: seed.orgA.id } })).map(
      (job) => job.kind,
    );
    expect(kinds).toEqual(expect.arrayContaining(["invoice.issued", "payment.recorded", "payment.reversed"]));
    const reversedEmails = await db.emailMessage.findMany({
      where: { organizationId: seed.orgA.id, recipientKind: "PORTAL" },
    });
    expect(reversedEmails.some((row) => row.subject.includes("reversed"))).toBe(false);
  });
});

describe("duplicate event protection", () => {
  it("does not create a second job or duplicate emails for the same idempotency key", async () => {
    const seed = await seedTwoOrganizations(db);
    const input = {
      organizationId: seed.orgA.id,
      kind: "invoice.issued" as const,
      entityType: "invoice",
      entityId: "inv-1",
      idempotencyKey: "invoice.issued:inv-1:1",
      payload: { number: "INV-1", href: "/invoices/inv-1", organizationName: "Northwind" },
      portal: { email: "alpha@northwind.test", name: "Client Alpha" },
    };
    await enqueueNotificationJob(db, input);
    await enqueueNotificationJob(db, input);
    expect(await db.notificationJob.count()).toBe(1);

    const provider = new MemoryEmailProvider();
    await processPendingJobs(db, { provider });
    await processPendingJobs(db, { provider });

    expect(await db.notificationJob.count()).toBe(1);
    const emails = await db.emailMessage.findMany();
    const keys = emails.map((row) => row.idempotencyKey);
    expect(new Set(keys).size).toBe(keys.length);
  });
});

describe("retry behavior and email providers", () => {
  it("keeps the business record when the provider fails, then delivers on retry", async () => {
    const seed = await seedTwoOrganizations(db);
    const sessionA = { ...seed.sessionOwnerA, organizationName: "Northwind", userName: "Owner A" };
    const created = await handleCreateInvoice(db, sessionA, invoiceBody(seed.clientA.id, { number: "INV-N-FAIL" }));
    expect(created.status).toBe(201);
    if (created.status !== 201) return;
    const issued = await handleIssueInvoice(db, sessionA, created.body.invoice.id);
    expect(issued.status).toBe(200);

    const failing = new FailingEmailProvider();
    await processPendingJobs(db, { provider: failing });

    const invoice = await db.invoice.findUnique({ where: { id: created.body.invoice.id } });
    expect(invoice?.status).toBe("ISSUED");

    const failedJob = await db.notificationJob.findFirst({ where: { kind: "invoice.issued" } });
    expect(failedJob?.status).toBe("PENDING");
    expect(failedJob?.lastError).toBeTruthy();
    const failedEmails = await db.emailMessage.findMany({ where: { jobId: failedJob?.id } });
    expect(failedEmails.every((row) => row.status === "FAILED")).toBe(true);

    const later = new Date(Date.now() + 60_000);
    const memory = new MemoryEmailProvider();
    await processPendingJobs(db, { now: later, provider: memory });
    const completed = await db.notificationJob.findUnique({ where: { id: failedJob!.id } });
    expect(completed?.status).toBe("COMPLETED");
    expect(memory.sent.length).toBeGreaterThan(0);
    const sent = await db.emailMessage.findMany({ where: { jobId: failedJob!.id } });
    expect(sent.every((row) => row.status === "SENT")).toBe(true);
  });

  it("reclaims a notification job stuck in PROCESSING", async () => {
    const seed = await seedTwoOrganizations(db);
    const sessionA = { ...seed.sessionOwnerA, organizationName: "Northwind" };
    const created = await handleCreateContract(db, sessionA, {
      title: "Stuck send",
      clientId: seed.clientA.id,
    });
    expect(created.status).toBe(201);
    if (created.status !== 201) return;
    await handleIssueContract(db, sessionA, created.body.contract.id);

    const job = await db.notificationJob.findFirst({ where: { kind: "contract.issued" } });
    expect(job).toBeTruthy();
    if (!job) return;
    await db.notificationJob.update({
      where: { id: job.id },
      data: {
        status: "PROCESSING",
        updatedAt: new Date(Date.now() - 60_000),
        lastError: "function timed out",
      },
    });

    const provider = new MemoryEmailProvider();
    await processPendingJobs(db, { provider });
    const completed = await db.notificationJob.findUnique({ where: { id: job.id } });
    expect(completed?.status).toBe("COMPLETED");
    expect(provider.sent.length).toBeGreaterThan(0);
  });
});

describe("tenant isolation and membership", () => {
  it("does not leak Organization B notifications or emails to Organization A", async () => {
    const seed = await seedTwoOrganizations(db);
    const sessionA = { ...seed.sessionOwnerA, organizationName: "Northwind" };
    const sessionB = { ...seed.sessionOwnerB, organizationName: "Contoso" };
    const createdA = await handleCreateContract(db, sessionA, {
      title: "Alpha Retainer",
      clientId: seed.clientA.id,
    });
    const createdB = await handleCreateContract(db, sessionB, {
      title: SECRET,
      clientId: seed.clientB.id,
    });
    expect(createdA.status).toBe(201);
    expect(createdB.status).toBe(201);
    if (createdA.status !== 201 || createdB.status !== 201) return;
    await handleIssueContract(db, sessionA, createdA.body.contract.id);
    await handleIssueContract(db, sessionB, createdB.body.contract.id);
    await processPendingJobs(db, { provider: new MemoryEmailProvider() });

    const list = await handleListNotifications(db, seed.sessionOwnerA);
    expect(list.status).toBe(200);
    if (list.status !== 200) return;
    expect(JSON.stringify(list.body)).not.toContain(SECRET);
    expect(JSON.stringify(list.body)).not.toContain(seed.orgB.id);
    expect(list.body.items.every((item) => !item.title.includes(SECRET))).toBe(true);

    const mark = await handleMarkNotificationsRead(db, seed.sessionOwnerA, {
      all: true,
      organizationId: seed.orgB.id,
    });
    expect(mark.status).toBe(200);
    const stillB = await db.notification.count({
      where: { organizationId: seed.orgB.id, readAt: null },
    });
    expect(stillB).toBeGreaterThan(0);
  });

  it("skips revoked members and rejects their notification API access", async () => {
    const seed = await seedTwoOrganizations(db);
    await setMembership(seed.adminA.id, seed.orgA.id, { status: "REVOKED" });
    const sessionA = { ...seed.sessionOwnerA, organizationName: "Northwind" };
    const created = await handleCreateContract(db, sessionA, {
      title: "Alpha Retainer",
      clientId: seed.clientA.id,
    });
    expect(created.status).toBe(201);
    if (created.status !== 201) return;
    await handleIssueContract(db, sessionA, created.body.contract.id);
    await processPendingJobs(db, { provider: new MemoryEmailProvider() });

    const adminNotices = await db.notification.count({
      where: { organizationId: seed.orgA.id, userId: seed.adminA.id },
    });
    expect(adminNotices).toBe(0);
    const ownerNotices = await db.notification.count({
      where: { organizationId: seed.orgA.id, userId: seed.ownerA.id },
    });
    expect(ownerNotices).toBeGreaterThan(0);

    const revoked = await handleListNotifications(db, seed.sessionAdminA);
    expect(revoked.status).toBe(403);
    expect(revoked.body).toEqual({ error: API_FORBIDDEN });
  });

  it("lets members read their own notices without audit:read, and rejects anonymous callers", async () => {
    const seed = await seedTwoOrganizations(db);
    const member = await handleListNotifications(db, seed.sessionMemberA);
    expect(member.status).toBe(200);
    const anonymous = await handleListNotifications(db, null);
    expect(anonymous.status).toBe(401);
    expect(anonymous.body).toEqual({ error: API_UNAUTHENTICATED });
  });
});

describe("portal recipient isolation and secret leakage", () => {
  it("emails the signer without creating an in-app row or leaking tokens", async () => {
    const seed = await seedTwoOrganizations(db);
    const sessionA = { ...seed.sessionOwnerA, organizationName: "Northwind" };
    const created = await handleCreateContract(db, sessionA, {
      title: "Alpha Portal MSA",
      clientId: seed.clientA.id,
      body: "Payment is due within 30 days.\n\n[signature: Client]",
    });
    expect(created.status).toBe(201);
    if (created.status !== 201) return;
    await handleIssueContract(db, sessionA, created.body.contract.id);
    const invite = await handleCreateSigningRequest(db, sessionA, created.body.contract.id, {
      signerName: "Client Alpha",
      signerEmail: "alpha@northwind.test",
    });
    expect(invite.status).toBe(201);
    if (invite.status !== 201) return;
    const token = invite.body.portalPath.replace("/review/", "");
    await handleResolvePortal(db, token);
    await handleAcceptPortal(db, token);
    const signed = await handleCompleteSignature(
      db,
      token,
      { typedName: "Client Alpha", consent: true },
      META,
    );
    expect(signed.status).toBe(200);

    const provider = new MemoryEmailProvider();
    await processPendingJobs(db, { provider });

    const portalEmails = await db.emailMessage.findMany({
      where: { organizationId: seed.orgA.id, recipientKind: "PORTAL" },
    });
    expect(portalEmails.length).toBeGreaterThan(0);
    expect(portalEmails.every((row) => row.recipientUserId === null)).toBe(true);
    expect(portalEmails.every((row) => row.toEmail === "alpha@northwind.test")).toBe(true);

    const inviteEmails = portalEmails.filter((row) => row.textBody.includes("/review/"));
    expect(inviteEmails.length).toBeGreaterThan(0);
    expect(inviteEmails.some((row) => row.textBody.includes(token))).toBe(true);

    const memberIds = [seed.ownerA.id, seed.adminA.id, seed.viewerA.id, seed.memberA.id];
    const notices = await db.notification.findMany({ where: { organizationId: seed.orgA.id } });
    expect(notices.every((row) => memberIds.includes(row.userId))).toBe(true);
    expect(notices.every((row) => row.kind !== "PORTAL")).toBe(true);
    expect(leaksSensitive(notices)).toBe(false);

    const jobs = await db.notificationJob.findMany({ where: { organizationId: seed.orgA.id } });
    expect(leaksSensitive(jobs.map((job) => job.payloadJson))).toBe(false);
    const otherEmails = portalEmails.filter((row) => !row.textBody.includes("/review/"));
    expect(leaksSensitive(otherEmails)).toBe(false);
    expect(JSON.stringify(jobs)).not.toContain(token);
    expect(JSON.stringify(notices)).not.toContain(token);
    expect(JSON.stringify(jobs)).not.toContain("tokenHash");
    expect(JSON.stringify(jobs)).not.toContain(META.ipAddress);
  });

  it("marks the signing invitation email sent when the outbox is processed", async () => {
    const seed = await seedTwoOrganizations(db);
    const sessionA = { ...seed.sessionOwnerA, organizationName: "Northwind" };
    const created = await handleCreateContract(db, sessionA, {
      title: "Alpha Portal MSA",
      clientId: seed.clientA.id,
      body: "Payment is due within 30 days.\n\n[signature: Client]",
    });
    expect(created.status).toBe(201);
    if (created.status !== 201) return;
    await handleIssueContract(db, sessionA, created.body.contract.id);
    const invite = await handleCreateSigningRequest(db, sessionA, created.body.contract.id, {
      signerName: "Client Alpha",
      signerEmail: "alpha@northwind.test",
    });
    expect(invite.status).toBe(201);

    const pending = await db.emailMessage.findMany({
      where: { organizationId: seed.orgA.id, recipientKind: "PORTAL", status: "PENDING" },
    });
    expect(pending.some((row) => row.subject.includes("Review and sign"))).toBe(true);

    const provider = new MemoryEmailProvider();
    await processPendingJobs(db, { provider });

    const sent = await db.emailMessage.findMany({
      where: { organizationId: seed.orgA.id, recipientKind: "PORTAL" },
    });
    expect(sent.some((row) => row.status === "SENT" && row.textBody.includes("/review/"))).toBe(true);
    expect(provider.sent.some((row) => row.to === "alpha@northwind.test")).toBe(true);
  });

  it("emails the invited teammate an accept link when the outbox is processed", async () => {
    const seed = await seedTwoOrganizations(db);
    const invite = await handleCreateInvitation(db, { ...seed.sessionOwnerA, organizationName: "Northwind" }, {
      email: "new.hire@example.com",
      role: "MEMBER",
    });
    expect(invite.status).toBe(201);

    const pending = await db.emailMessage.findMany({
      where: { organizationId: seed.orgA.id, recipientKind: "INVITEE", status: "PENDING" },
    });
    expect(pending.some((row) => row.toEmail === "new.hire@example.com")).toBe(true);
    expect(pending.some((row) => row.textBody.includes("/invite/") && row.subject.includes("invited"))).toBe(
      true,
    );

    const provider = new MemoryEmailProvider();
    await processPendingJobs(db, { provider });

    const sent = await db.emailMessage.findMany({
      where: { organizationId: seed.orgA.id, recipientKind: "INVITEE" },
    });
    expect(sent.some((row) => row.status === "SENT" && row.toEmail === "new.hire@example.com")).toBe(true);
    expect(provider.sent.some((row) => row.to === "new.hire@example.com")).toBe(true);

    const jobs = await db.notificationJob.findMany({ where: { organizationId: seed.orgA.id } });
    expect(JSON.stringify(jobs)).not.toContain("/invite/");
    expect(leaksSensitive(jobs.map((job) => job.payloadJson))).toBe(false);
  });

  it("does not email the portal client when they decline", async () => {
    const seed = await seedTwoOrganizations(db);
    const sessionA = { ...seed.sessionOwnerA, organizationName: "Northwind" };
    const created = await handleCreateContract(db, sessionA, {
      title: "Alpha Portal MSA",
      clientId: seed.clientA.id,
    });
    expect(created.status).toBe(201);
    if (created.status !== 201) return;
    await handleIssueContract(db, sessionA, created.body.contract.id);
    const invite = await handleCreateSigningRequest(db, sessionA, created.body.contract.id, {
      signerName: "Client Alpha",
      signerEmail: "alpha@northwind.test",
    });
    expect(invite.status).toBe(201);
    if (invite.status !== 201) return;
    const token = invite.body.portalPath.replace("/review/", "");
    await handleDeclinePortal(db, token);
    await processPendingJobs(db, { provider: new MemoryEmailProvider() });

    const declinedJobs = await db.notificationJob.findMany({ where: { kind: "contract.declined" } });
    expect(declinedJobs).toHaveLength(1);
    const portalDeclined = await db.emailMessage.findMany({
      where: { jobId: declinedJobs[0]!.id, recipientKind: "PORTAL" },
    });
    expect(portalDeclined).toHaveLength(0);
    const memberNotices = await db.notification.findMany({ where: { kind: "contract.declined" } });
    expect(memberNotices.length).toBeGreaterThan(0);
  });
});

describe("scheduled overdue and expiring jobs", () => {
  it("enqueues overdue invoices, expiring contracts, and expiring signing requests once", async () => {
    const seed = await seedTwoOrganizations(db);
    const sessionA = { ...seed.sessionOwnerA, organizationName: "Northwind" };
    const invoice = await handleCreateInvoice(
      db,
      sessionA,
      invoiceBody(seed.clientA.id, { number: "INV-OVERDUE", dueAt: "2020-01-01" }),
    );
    expect(invoice.status).toBe(201);
    if (invoice.status !== 201) return;
    await handleIssueInvoice(db, sessionA, invoice.body.invoice.id);

    const contract = await handleCreateContract(db, sessionA, {
      title: "Expiring MSA",
      clientId: seed.clientA.id,
      endDate: "2026-08-30",
    });
    expect(contract.status).toBe(201);
    if (contract.status !== 201) return;
    await handleIssueContract(db, sessionA, contract.body.contract.id);
    await db.contract.update({
      where: { id: contract.body.contract.id },
      data: { endDate: new Date("2026-08-30T00:00:00.000Z") },
    });

    const invite = await handleCreateSigningRequest(db, sessionA, contract.body.contract.id, {
      signerName: "Client Alpha",
      signerEmail: "alpha@northwind.test",
    });
    expect(invite.status).toBe(201);
    if (invite.status !== 201) return;
    await db.signingRequest.update({
      where: { id: invite.body.invitation.id },
      data: { expiresAt: new Date("2026-08-24T13:00:00.000Z") },
    });

    const now = new Date("2026-08-24T12:00:00.000Z");
    await enqueueDueNotificationJobs(db, now);
    await enqueueDueNotificationJobs(db, now);
    await processPendingJobs(db, { now, provider: new MemoryEmailProvider() });

    const kinds = (await db.notificationJob.findMany({ where: { organizationId: seed.orgA.id } })).map(
      (job) => job.kind,
    );
    expect(kinds.filter((kind) => kind === "invoice.overdue")).toHaveLength(1);
    expect(kinds.filter((kind) => kind === "contract.expiring")).toHaveLength(1);
    expect(kinds.filter((kind) => kind === "signing_request.expiring")).toHaveLength(1);
  });
});
