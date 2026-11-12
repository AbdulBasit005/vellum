import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { PrismaClient } from "@prisma/client";
import { hash } from "bcryptjs";

const root = path.resolve(__dirname, "../..");

function loadDotEnv() {
  try {
    const text = readFileSync(path.join(root, ".env"), "utf8");
    for (const line of text.split(/\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;
      const eq = trimmed.indexOf("=");
      if (eq <= 0) continue;
      const key = trimmed.slice(0, eq);
      let value = trimmed.slice(eq + 1);
      if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
        value = value.slice(1, -1);
      }
      if (process.env[key] == null || process.env[key] === "") {
        process.env[key] = value;
      }
    }
  } catch {
    // Tests still run if DATABASE_URL / TEST_DATABASE_URL are provided by the environment.
  }
}

loadDotEnv();

const DEFAULT_TEST_DATABASE_URL =
  "postgresql://postgres:postgres@localhost:5432/contract_saas_test";

let schemaReady = false;

function testDatabaseUrl() {
  return process.env.TEST_DATABASE_URL?.trim() || DEFAULT_TEST_DATABASE_URL;
}

function adminDatabaseUrl(databaseUrl: string) {
  const parsed = new URL(databaseUrl);
  const dbName = decodeURIComponent(parsed.pathname.replace(/^\//, "")).split("/")[0];
  if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(dbName)) {
    throw new Error("TEST_DATABASE_URL must use a simple database name.");
  }
  parsed.pathname = "/postgres";
  parsed.search = "";
  return { adminUrl: parsed.toString(), dbName };
}

function ensureTestDatabase(databaseUrl: string) {
  const { adminUrl, dbName } = adminDatabaseUrl(databaseUrl);
  const createSql = `CREATE DATABASE ${dbName};`;
  try {
    execSync(`npx.cmd prisma db execute --stdin --url "${adminUrl}"`, {
      cwd: root,
      env: { ...process.env, DATABASE_URL: adminUrl },
      input: createSql,
      stdio: ["pipe", "pipe", "pipe"],
      shell: "cmd.exe",
      encoding: "utf8",
    });
    return;
  } catch (error) {
    const message =
      error instanceof Error
        ? `${error.message}\n${"stderr" in error ? String((error as { stderr?: string }).stderr ?? "") : ""}`
        : String(error);
    if (/already exists/i.test(message)) return;
  }

  try {
    execSync(`docker compose exec -T db psql -U postgres -d postgres -c "CREATE DATABASE ${dbName};"`, {
      cwd: root,
      stdio: ["pipe", "pipe", "pipe"],
      encoding: "utf8",
    });
  } catch (error) {
    const message =
      error instanceof Error
        ? `${error.message}\n${"stderr" in error ? String((error as { stderr?: string }).stderr ?? "") : ""}`
        : String(error);
    if (/already exists/i.test(message)) return;
    throw new Error(
      "PostgreSQL is required for tests. Start it with `docker compose up -d db`, then retry.",
    );
  }
}

function migrateTestDatabase(databaseUrl: string) {
  execSync("npx.cmd prisma migrate deploy", {
    cwd: root,
    env: { ...process.env, DATABASE_URL: databaseUrl, DIRECT_URL: databaseUrl },
    stdio: "pipe",
    shell: "cmd.exe",
    encoding: "utf8",
  });
}

export async function createTestDb() {
  const url = testDatabaseUrl();
  if (!schemaReady) {
    ensureTestDatabase(url);
    migrateTestDatabase(url);
    schemaReady = true;
  }

  return new PrismaClient({
    datasources: { db: { url } },
  });
}

const TRUNCATE_TABLES = [
  "AdminAuditLog",
  "PlatformAdminSession",
  "PlatformAdmin",
  "DailyMetricSnapshot",
  "BillingPaymentAttempt",
  "PromoRedemption",
  "SubscriptionEvent",
  "Subscription",
  "PromoCode",
  "Plan",
  "UserGeoSeen",
  "AuditLog",
  "EmailMessage",
  "Notification",
  "NotificationJob",
  "NotificationPreference",
  "InvoiceLineItem",
  "InvoiceVersion",
  "Payment",
  "SignedDocument",
  "Signature",
  "SigningRequest",
  "Document",
  "Invoice",
  "Quotation",
  "ContractVersion",
  "Contract",
  "ClientNote",
  "ClientContact",
  "Client",
  "SalarySlip",
  "Employee",
  "MembershipInvitation",
  "TemplateVariable",
  "TemplateClause",
  "TemplateVersion",
  "Template",
  "Membership",
  "Organization",
  "User",
] as const;

export async function resetDb(db: PrismaClient) {
  const tables = TRUNCATE_TABLES.map((name) => `"${name}"`).join(", ");
  const sql = `TRUNCATE TABLE ${tables} RESTART IDENTITY CASCADE`;
  let lastError: unknown;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      await db.$executeRawUnsafe(sql);
      return;
    } catch (error) {
      lastError = error;
      await new Promise((resolve) => setTimeout(resolve, 100 * (attempt + 1)));
    }
  }
  throw lastError;
}

export async function seedTwoOrganizations(db: PrismaClient) {
  const passwordHash = await hash("password12", 8);

  const [orgA, orgB] = await Promise.all([
    db.organization.create({ data: { name: "Northwind", slug: "northwind" } }),
    db.organization.create({ data: { name: "Contoso", slug: "contoso" } }),
  ]);

  const [ownerA, adminA, viewerA, memberA, ownerB] = await Promise.all([
    db.user.create({
      data: { email: "owner-a@example.com", name: "Owner A", passwordHash },
    }),
    db.user.create({
      data: { email: "admin-a@example.com", name: "Admin A", passwordHash },
    }),
    db.user.create({
      data: { email: "viewer-a@example.com", name: "Viewer A", passwordHash },
    }),
    db.user.create({
      data: { email: "member-a@example.com", name: "Member A", passwordHash },
    }),
    db.user.create({
      data: { email: "owner-b@example.com", name: "Owner B", passwordHash },
    }),
  ]);

  await db.membership.createMany({
    data: [
      { userId: ownerA.id, organizationId: orgA.id, role: "OWNER", status: "ACTIVE" },
      { userId: adminA.id, organizationId: orgA.id, role: "ADMIN", status: "ACTIVE" },
      { userId: viewerA.id, organizationId: orgA.id, role: "VIEWER", status: "ACTIVE" },
      { userId: memberA.id, organizationId: orgA.id, role: "MEMBER", status: "ACTIVE" },
      { userId: ownerB.id, organizationId: orgB.id, role: "OWNER", status: "ACTIVE" },
    ],
  });

  const clientA = await db.client.create({
    data: {
      organizationId: orgA.id,
      name: "Client Alpha",
      company: "Alpha LLC",
      email: "alpha@northwind.test",
      status: "ACTIVE",
    },
  });

  const clientB = await db.client.create({
    data: {
      organizationId: orgB.id,
      name: "Client Bravo Secret",
      company: "Bravo Holdings",
      email: "bravo@contoso.test",
      notes: "SECRET_NOTE_ORG_B",
      status: "ACTIVE",
    },
  });

  return {
    orgA,
    orgB,
    ownerA,
    adminA,
    viewerA,
    memberA,
    ownerB,
    clientA,
    clientB,
    sessionOwnerA: { userId: ownerA.id, organizationId: orgA.id, role: "OWNER" },
    sessionAdminA: { userId: adminA.id, organizationId: orgA.id, role: "ADMIN" },
    sessionViewerA: { userId: viewerA.id, organizationId: orgA.id, role: "VIEWER" },
    sessionMemberA: { userId: memberA.id, organizationId: orgA.id, role: "MEMBER" },
    sessionOwnerB: { userId: ownerB.id, organizationId: orgB.id, role: "OWNER" },
  };
}
