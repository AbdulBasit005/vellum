const { PrismaClient } = require("@prisma/client");

const BASE = process.env.QA_BASE_URL || "http://localhost:3000";
const PASSWORD = "password12";
const SECRET = "INV-B-SECRET";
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

async function json(jar, path, init = {}) {
  const response = await request(jar, path, {
    ...init,
    headers: { "content-type": "application/json", ...(init.headers || {}) },
  });
  const text = await response.text();
  let body = null;
  try {
    body = JSON.parse(text);
  } catch {
    body = { raw: text };
  }
  return { status: response.status, body, response };
}

function payload(clientId, extras = {}) {
  return {
    clientId,
    currency: "USD",
    dueAt: "2026-09-01",
    notes: "Net 15",
    paymentTerms: "Due on receipt",
    discount: "10.00",
    taxPercent: "20",
    taxLabel: "VAT",
    lines: [
      { description: "Design", quantity: "1", unitPrice: "100.00" },
      { description: "Hours", quantity: "2.5", unitPrice: "150.00" },
    ],
    ...extras,
  };
}

async function main() {
  const db = new PrismaClient();
  const ownerA = await signIn("qa-owner-a@vellum.test");
  const ownerB = await signIn("qa-owner-b@vellum.test");
  const viewer = await signIn("qa-viewer-a@vellum.test");
  record("Sign in", Boolean(ownerA.session?.organizationId && ownerB.session?.organizationId));

  const clientA = await db.client.findFirst({
    where: { name: { contains: "QA Client A" }, deletedAt: null },
  });
  const clientB = await db.client.findFirst({
    where: { organizationId: ownerB.session.organizationId, deletedAt: null },
  });
  if (!clientA || !clientB) {
    record("QA clients exist", false);
    await db.$disconnect();
    process.exit(1);
  }

  const stamp = Date.now();
  const createdA = await json(ownerA.jar, "/api/invoices", {
    method: "POST",
    body: JSON.stringify(payload(clientA.id, { number: `INV-QA-${stamp}` })),
  });
  record(
    "Create invoice A",
    createdA.status === 201 && createdA.body.invoice?.totalCents === 55800,
    String(createdA.status),
  );
  const invoiceAId = createdA.body.invoice?.id;
  record("Public invoice omits organizationId", !JSON.stringify(createdA.body).includes(ownerA.session.organizationId));

  const createdB = await json(ownerB.jar, "/api/invoices", {
    method: "POST",
    body: JSON.stringify(payload(clientB.id, { number: SECRET, notes: SECRET })),
  });
  record("Create invoice B", createdB.status === 201, String(createdB.status));
  const invoiceBId = createdB.body.invoice?.id;

  const viewerCreate = await json(viewer.jar, "/api/invoices", {
    method: "POST",
    body: JSON.stringify(payload(clientA.id)),
  });
  record("Viewer cannot create invoices", viewerCreate.status === 403);

  const invalidClient = await json(ownerA.jar, "/api/invoices", {
    method: "POST",
    body: JSON.stringify(payload(clientB.id)),
  });
  record("Invalid client is rejected", invalidClient.status === 404);
  record("Invalid client does not leak org B", !JSON.stringify(invalidClient.body).includes(SECRET));

  const contractB = await db.contract.findFirst({
    where: { organizationId: ownerB.session.organizationId, deletedAt: null },
  });
  const invalidContract = await json(ownerA.jar, "/api/invoices", {
    method: "POST",
    body: JSON.stringify(payload(clientA.id, { contractId: contractB?.id || "missing-contract" })),
  });
  record("Invalid contract is rejected", invalidContract.status === 404);

  const duplicate = await json(ownerA.jar, "/api/invoices", {
    method: "POST",
    body: JSON.stringify(payload(clientA.id, { number: `INV-QA-${stamp}` })),
  });
  record("Duplicate invoice number is rejected", duplicate.status === 409);

  const listA = await json(ownerA.jar, "/api/invoices?q=INV-QA");
  record(
    "Org A list does not include org B",
    listA.status === 200 && !JSON.stringify(listA.body).includes(SECRET),
  );

  const crossGet = await json(ownerA.jar, `/api/invoices/${invoiceBId}`);
  record("Cross-org invoice GET is 404", crossGet.status === 404 && !JSON.stringify(crossGet.body).includes(SECRET));

  const draftPdf = await request(ownerA.jar, `/api/invoices/${invoiceAId}/pdf`);
  record("Draft PDF is not available", draftPdf.status === 404);

  const viewerIssue = await json(viewer.jar, `/api/invoices/${invoiceAId}/lifecycle`, {
    method: "POST",
    body: JSON.stringify({ action: "issue" }),
  });
  record("Viewer cannot issue", viewerIssue.status === 403);

  const issued = await json(ownerA.jar, `/api/invoices/${invoiceAId}/lifecycle`, {
    method: "POST",
    body: JSON.stringify({ action: "issue" }),
  });
  record("Issue invoice", issued.status === 200 && issued.body.invoice?.status === "ISSUED");

  const mutate = await json(ownerA.jar, `/api/invoices/${invoiceAId}`, {
    method: "PATCH",
    body: JSON.stringify(payload(clientA.id, { notes: "silent rewrite" })),
  });
  record("Issued invoice is immutable", mutate.status === 409);

  const pdfA = await request(ownerA.jar, `/api/invoices/${invoiceAId}/pdf?download=1`);
  const pdfBytes = Buffer.from(await pdfA.arrayBuffer());
  record("Issued PDF is a document", pdfA.status === 200 && pdfBytes.subarray(0, 5).toString() === "%PDF-");

  await db.client.update({
    where: { id: clientA.id },
    data: { name: `QA Client A renamed ${stamp}` },
  });
  const pdfAfter = await request(ownerA.jar, `/api/invoices/${invoiceAId}/pdf?download=1`);
  const pdfAfterBytes = Buffer.from(await pdfAfter.arrayBuffer());
  record("PDF snapshot ignores later client rename", pdfAfterBytes.equals(pdfBytes));
  await db.client.update({
    where: { id: clientA.id },
    data: { name: "QA Client A" },
  });

  const viewerPdf = await request(viewer.jar, `/api/invoices/${invoiceAId}/pdf`);
  record("Viewer can download org A PDF", viewerPdf.status === 200);

  await json(ownerB.jar, `/api/invoices/${invoiceBId}/lifecycle`, {
    method: "POST",
    body: JSON.stringify({ action: "issue" }),
  });
  const crossPdf = await request(ownerA.jar, `/api/invoices/${invoiceBId}/pdf?download=1`);
  const crossText = await crossPdf.text();
  record("Cross-org PDF is 404", crossPdf.status === 404 && !crossText.includes(SECRET));

  const anon = await fetch(`${BASE}/api/invoices/${invoiceAId}/pdf`);
  record("Unauthenticated PDF is 401", anon.status === 401);

  const voided = await json(ownerA.jar, `/api/invoices/${invoiceAId}/lifecycle`, {
    method: "POST",
    body: JSON.stringify({ action: "void" }),
  });
  record("Void issued invoice", voided.status === 200 && voided.body.invoice?.status === "VOID");

  const pdfVoid = await request(ownerA.jar, `/api/invoices/${invoiceAId}/pdf`);
  record("Voided invoice PDF remains", pdfVoid.status === 200);

  const failed = results.filter((item) => !item.ok);
  console.log(`\n${results.length - failed.length}/${results.length} passed`);
  await db.$disconnect();
  process.exit(failed.length ? 1 : 0);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
