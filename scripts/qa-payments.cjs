const { PrismaClient } = require("@prisma/client");

const BASE = process.env.QA_BASE_URL || "http://localhost:3000";
const PASSWORD = "password12";
const SECRET = "PAY-B-SECRET";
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

function invoicePayload(clientId, extras = {}) {
  return {
    clientId,
    currency: "USD",
    dueAt: "2026-09-01",
    taxPercent: "0",
    lines: [{ description: "Retainer", quantity: "1", unitPrice: "150.00" }],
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
    body: JSON.stringify(invoicePayload(clientA.id, { number: `INV-PAY-${stamp}` })),
  });
  const invoiceAId = createdA.body.invoice?.id;
  await json(ownerA.jar, `/api/invoices/${invoiceAId}/lifecycle`, {
    method: "POST",
    body: JSON.stringify({ action: "issue" }),
  });

  const draftA = await json(ownerA.jar, "/api/invoices", {
    method: "POST",
    body: JSON.stringify(invoicePayload(clientA.id, { number: `INV-PAY-DRAFT-${stamp}` })),
  });

  const createdB = await json(ownerB.jar, "/api/invoices", {
    method: "POST",
    body: JSON.stringify(invoicePayload(clientB.id, { number: SECRET })),
  });
  const invoiceBId = createdB.body.invoice?.id;
  await json(ownerB.jar, `/api/invoices/${invoiceBId}/lifecycle`, {
    method: "POST",
    body: JSON.stringify({ action: "issue" }),
  });

  const draftPay = await json(ownerA.jar, "/api/payments", {
    method: "POST",
    body: JSON.stringify({
      invoiceId: draftA.body.invoice?.id,
      amount: "10.00",
      method: "CASH",
      receivedAt: "2026-08-20",
    }),
  });
  record("Draft invoice payment is rejected", draftPay.status === 409);

  const zero = await json(ownerA.jar, "/api/payments", {
    method: "POST",
    body: JSON.stringify({
      invoiceId: invoiceAId,
      amount: "0.00",
      method: "CASH",
      receivedAt: "2026-08-20",
    }),
  });
  record("Zero payment is rejected", zero.status === 400);

  const over = await json(ownerA.jar, "/api/payments", {
    method: "POST",
    body: JSON.stringify({
      invoiceId: invoiceAId,
      amount: "150.01",
      method: "CASH",
      receivedAt: "2026-08-20",
    }),
  });
  record("Overpayment is rejected", over.status === 409);

  const mismatch = await json(ownerA.jar, "/api/payments", {
    method: "POST",
    body: JSON.stringify({
      invoiceId: invoiceAId,
      amount: "10.00",
      currency: "EUR",
      method: "CASH",
      receivedAt: "2026-08-20",
    }),
  });
  record("Currency mismatch is rejected", mismatch.status === 409);

  const wrongOrg = await json(ownerA.jar, "/api/payments", {
    method: "POST",
    body: JSON.stringify({
      invoiceId: invoiceBId,
      amount: "10.00",
      method: "CASH",
      receivedAt: "2026-08-20",
    }),
  });
  record("Wrong organization invoice is rejected", wrongOrg.status === 404);

  const viewerPay = await json(viewer.jar, "/api/payments", {
    method: "POST",
    body: JSON.stringify({
      invoiceId: invoiceAId,
      amount: "10.00",
      method: "CASH",
      receivedAt: "2026-08-20",
    }),
  });
  record("Viewer cannot record payments", viewerPay.status === 403);

  const first = await json(ownerA.jar, "/api/payments", {
    method: "POST",
    body: JSON.stringify({
      invoiceId: invoiceAId,
      amount: "50.00",
      method: "BANK_TRANSFER",
      receivedAt: "2026-08-20",
    }),
  });
  record("Partial payment is recorded", first.status === 201 && first.body.payment?.amountCents === 5000);
  record("Public payment omits organizationId", !JSON.stringify(first.body).includes(ownerA.session.organizationId));
  const paymentAId = first.body.payment?.id;

  const invoiceAfter = await json(ownerA.jar, `/api/invoices/${invoiceAId}`);
  record(
    "Partial payment marks invoice partially paid",
    invoiceAfter.body.invoice?.status === "PARTIALLY_PAID" && invoiceAfter.body.invoice?.balanceCents === 10000,
  );

  const rest = await json(ownerA.jar, "/api/payments", {
    method: "POST",
    body: JSON.stringify({
      invoiceId: invoiceAId,
      amount: "100.00",
      method: "CARD",
      receivedAt: "2026-08-21",
    }),
  });
  record("Full remaining payment marks invoice paid", rest.status === 201);
  const paidInvoice = await json(ownerA.jar, `/api/invoices/${invoiceAId}`);
  record("Invoice paid status is derived from the ledger", paidInvoice.body.invoice?.status === "PAID" && paidInvoice.body.invoice?.balanceCents === 0);

  const payB = await json(ownerB.jar, "/api/payments", {
    method: "POST",
    body: JSON.stringify({
      invoiceId: invoiceBId,
      amount: "25.00",
      method: "CASH",
      receivedAt: "2026-08-20",
      notes: SECRET,
    }),
  });
  record("Create payment B", payB.status === 201);
  const paymentBId = payB.body.payment?.id;

  const listA = await json(ownerA.jar, "/api/payments");
  record("Org A list does not include org B", listA.status === 200 && !JSON.stringify(listA.body).includes(SECRET));

  const cross = await json(ownerA.jar, `/api/payments/${paymentBId}`);
  record("Cross-org payment GET is 404", cross.status === 404 && !JSON.stringify(cross.body).includes(SECRET));

  const receipt = await request(ownerA.jar, `/api/payments/${paymentAId}/receipt?download=1`);
  const receiptBytes = Buffer.from(await receipt.arrayBuffer());
  record("Receipt is a PDF", receipt.status === 200 && receiptBytes.subarray(0, 5).toString() === "%PDF-");

  const viewerReceipt = await request(viewer.jar, `/api/payments/${paymentAId}/receipt`);
  record("Viewer can download org A receipt", viewerReceipt.status === 200);

  const crossReceipt = await request(ownerA.jar, `/api/payments/${paymentBId}/receipt`);
  const crossText = await crossReceipt.text();
  record("Cross-org receipt is 404", crossReceipt.status === 404 && !crossText.includes(SECRET));

  const anon = await fetch(`${BASE}/api/payments/${paymentAId}/receipt`);
  record("Unauthenticated receipt is 401", anon.status === 401);

  const reverseLast = await json(ownerA.jar, `/api/payments/${rest.body.payment?.id}/lifecycle`, {
    method: "POST",
    body: JSON.stringify({ action: "reverse", reason: "Correction" }),
  });
  record("Payment reversal succeeds", reverseLast.status === 200 && reverseLast.body.payment?.status === "REVERSED");
  const afterReverse = await json(ownerA.jar, `/api/invoices/${invoiceAId}`);
  record(
    "Reversal restores outstanding balance",
    afterReverse.body.invoice?.status === "PARTIALLY_PAID" && afterReverse.body.invoice?.balanceCents === 10000,
  );

  const voidedB = await json(ownerB.jar, `/api/invoices/${invoiceBId}/lifecycle`, {
    method: "POST",
    body: JSON.stringify({ action: "void" }),
  });
  record("Cannot void invoice with recorded payments", voidedB.status === 409);

  const failed = results.filter((item) => !item.ok);
  console.log(`\n${results.length - failed.length}/${results.length} passed`);
  await db.$disconnect();
  process.exit(failed.length ? 1 : 0);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
