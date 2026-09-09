const { PrismaClient } = require("@prisma/client");

const BASE = process.env.QA_BASE_URL || "http://localhost:3000";
const PASSWORD = "password12";
const SECRET = "SECRET_PDF_ORG_B";
const SNAPSHOT = "Payment is due within 30 days.";
const LIVE = "Payment is due within 15 days.";
const results = [];

function record(name, ok, detail = "") {
  results.push({ name, ok, detail });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? ` — ${detail}` : ""}`);
}

function storeCookies(jar, response) {
  const raw = typeof response.headers.getSetCookie === "function" ? response.headers.getSetCookie() : [];
  for (const cookie of raw) {
    const [pair] = cookie.split(";");
    const eq = pair.indexOf("=");
    if (eq > 0) jar.set(pair.slice(0, eq), pair.slice(eq + 1));
  }
}

function cookieHeader(jar) {
  return [...jar.entries()].map(([name, value]) => `${name}=${value}`).join("; ");
}

async function request(jar, path, init = {}) {
  const headers = new Headers(init.headers);
  const cookies = cookieHeader(jar);
  if (cookies) headers.set("cookie", cookies);
  const response = await fetch(`${BASE}${path}`, { redirect: "manual", ...init, headers });
  storeCookies(jar, response);
  return response;
}

async function signIn(email) {
  const jar = new Map();
  const csrfRes = await request(jar, "/api/auth/csrf");
  const { csrfToken } = await csrfRes.json();
  await request(jar, "/api/auth/callback/credentials", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      csrfToken,
      email,
      password: PASSWORD,
      callbackUrl: `${BASE}/dashboard`,
      json: "true",
    }),
  });
  return { jar, session: await (await request(jar, "/api/auth/session")).json() };
}

async function main() {
  const db = new PrismaClient();
  const ownerA = await signIn("qa-owner-a@vellum.test");
  record("Sign in", Boolean(ownerA.session?.organizationId));

  const orgA = await db.organization.findFirst({ where: { slug: "qa-northwind" } });
  const orgB = await db.organization.findFirst({ where: { slug: "qa-contoso" } });
  const clientA = await db.client.findFirst({
    where: { organizationId: orgA?.id, name: { contains: "QA Client A" }, deletedAt: null },
  });
  const clientB = await db.client.findFirst({
    where: { organizationId: orgB?.id, deletedAt: null },
  });

  if (!orgA || !orgB || !clientA || !clientB) {
    record("QA organizations and clients exist", false, "run prior QA seeds first");
    await db.$disconnect();
    process.exit(1);
  }

  const contractA = await db.contract.create({
    data: {
      organizationId: orgA.id,
      clientId: clientA.id,
      title: `PDF QA ${Date.now()}`,
      status: "DRAFT",
      currentVersion: 1,
      currency: "USD",
      valueCents: 150000,
      templateId: null,
    },
  });
  await db.contractVersion.create({
    data: {
      organizationId: orgA.id,
      contractId: contractA.id,
      version: 1,
      title: contractA.title,
      body: `${SNAPSHOT}\n\nConfidentiality\nEach party shall keep information secret.\n\n| Item | Amount |\n| --- | --- |\n| Retainer | $1,500.00 |\n\n[signature: Authorized signatory]`,
      valueCents: 150000,
      currency: "USD",
      startDate: new Date("2026-01-15T00:00:00.000Z"),
      clientName: clientA.name,
      clientCompany: clientA.company,
      organizationName: orgA.name,
      templateVersion: 1,
    },
  });

  const contractB = await db.contract.create({
    data: {
      organizationId: orgB.id,
      clientId: clientB.id,
      title: SECRET,
      status: "DRAFT",
      currentVersion: 1,
      currency: "USD",
    },
  });
  await db.contractVersion.create({
    data: {
      organizationId: orgB.id,
      contractId: contractB.id,
      version: 1,
      title: SECRET,
      body: `${SECRET} ${LIVE}`,
      clientName: "Org B Client",
      organizationName: orgB.name,
    },
  });

  const anonymous = await fetch(`${BASE}/api/contracts/${contractA.id}/pdf`);
  record("Unauthenticated PDF access is denied", anonymous.status === 401 || anonymous.status === 307 || anonymous.status === 302);

  const pdf = await request(ownerA.jar, `/api/contracts/${contractA.id}/pdf`);
  const pdfBytes = Buffer.from(await pdf.arrayBuffer());
  record(
    "Owner can preview the PDF",
    pdf.status === 200 &&
      pdf.headers.get("content-type")?.includes("pdf") &&
      pdfBytes.subarray(0, 5).toString() === "%PDF-" &&
      (pdf.headers.get("content-disposition") || "").includes("inline"),
  );

  const download = await request(ownerA.jar, `/api/contracts/${contractA.id}/pdf?download=1`);
  record(
    "Owner can download the PDF",
    download.status === 200 && (download.headers.get("content-disposition") || "").includes("attachment"),
  );

  const missing = await request(ownerA.jar, `/api/contracts/${contractA.id}/pdf?version=99`);
  const missingBody = await missing.text();
  record(
    "Unknown version is not found",
    missing.status === 404 && !missingBody.includes(SNAPSHOT) && !missingBody.includes(SECRET),
  );

  const cross = await request(ownerA.jar, `/api/contracts/${contractB.id}/pdf?download=1`);
  const crossBody = await cross.text();
  record(
    "Cross-organization PDF access is not found",
    cross.status === 404 && !crossBody.includes(SECRET) && !crossBody.includes(LIVE),
  );

  const preview = await request(ownerA.jar, `/contracts/${contractA.id}/document`);
  const previewHtml = await preview.text();
  record(
    "Preview page is snapshot-sourced",
    preview.status === 200 &&
      previewHtml.includes("stored snapshot") &&
      previewHtml.includes("does not read the live template") &&
      previewHtml.includes("Download PDF"),
  );

  const before = await db.contractVersion.findFirst({ where: { contractId: contractA.id, version: 1 } });
  const contractBefore = await db.contract.findUnique({ where: { id: contractA.id } });
  const afterPdf = await request(ownerA.jar, `/api/contracts/${contractA.id}/pdf`);
  const afterVersion = await db.contractVersion.findFirst({ where: { contractId: contractA.id, version: 1 } });
  const contractAfter = await db.contract.findUnique({ where: { id: contractA.id } });
  record(
    "Generating a PDF does not mutate the contract snapshot",
    afterPdf.status === 200 &&
      afterVersion?.body === before?.body &&
      afterVersion?.body.includes(SNAPSHOT) &&
      !afterVersion?.body.includes(LIVE) &&
      contractAfter?.updatedAt.getTime() === contractBefore?.updatedAt.getTime(),
  );

  const viewer = await signIn("qa-viewer-a@vellum.test");
  const viewerPdf = await request(viewer.jar, `/api/contracts/${contractA.id}/pdf`);
  record("Viewer can open the PDF", viewerPdf.status === 200);

  await db.$disconnect();
  const failed = results.filter((item) => !item.ok);
  console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
  if (failed.length) process.exit(1);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
