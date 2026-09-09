const { PrismaClient } = require("@prisma/client");

const BASE = process.env.QA_BASE_URL || "http://localhost:3000";
const PASSWORD = "password12";
const THIRTY = "Payment is due within 30 days.";
const SECRET = "SECRET_PORTAL_ORG_B";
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

  const createdA = await json(ownerA.jar, "/api/contracts", {
    method: "POST",
    body: JSON.stringify({ title: `Portal QA ${Date.now()}`, clientId: clientA.id, body: THIRTY }),
  });
  record("Create contract A", createdA.status === 201, String(createdA.status));
  const contractAId = createdA.body.contract?.id;
  const issuedA = await json(ownerA.jar, `/api/contracts/${contractAId}/lifecycle`, {
    method: "POST",
    body: JSON.stringify({ action: "issue" }),
  });
  record("Issue contract A", issuedA.status === 200);

  const createdB = await json(ownerB.jar, "/api/contracts", {
    method: "POST",
    body: JSON.stringify({ title: SECRET, clientId: clientB.id, body: SECRET }),
  });
  const contractBId = createdB.body.contract?.id;
  await json(ownerB.jar, `/api/contracts/${contractBId}/lifecycle`, {
    method: "POST",
    body: JSON.stringify({ action: "issue" }),
  });

  const viewerInvite = await json(viewer.jar, `/api/contracts/${contractAId}/portal`, {
    method: "POST",
    body: JSON.stringify({ signerName: "QA Client A", signerEmail: "alpha@northwind.test" }),
  });
  record("Viewer cannot send invitations", viewerInvite.status === 403);

  const crossInvite = await json(ownerA.jar, `/api/contracts/${contractBId}/portal`, {
    method: "POST",
    body: JSON.stringify({ signerName: "Bravo", signerEmail: "bravo@contoso.test" }),
  });
  record(
    "Cannot invite another organization's contract",
    crossInvite.status === 404 && !JSON.stringify(crossInvite.body).includes(SECRET),
  );

  const invite = await json(ownerA.jar, `/api/contracts/${contractAId}/portal`, {
    method: "POST",
    body: JSON.stringify({ signerName: "QA Client A", signerEmail: "qa-client-a@vellum.test" }),
  });
  record("Owner can create a portal invitation", invite.status === 201 && Boolean(invite.body.portalPath));
  const token = String(invite.body.portalPath || "").replace("/review/", "");
  record("Invitation does not return a token hash", !JSON.stringify(invite.body).includes("tokenHash"));

  const anonymous = await fetch(`${BASE}/review/${token}`);
  const anonymousHtml = await anonymous.text();
  record(
    "Valid invitation is reachable without org sign-in",
    anonymous.status === 200 &&
      anonymousHtml.includes("issued contract snapshot") &&
      anonymousHtml.includes("Continue to signing") === false &&
      !anonymousHtml.includes(ownerA.session.organizationId),
  );

  const pdf = await fetch(`${BASE}/review/${token}/pdf`);
  const pdfBytes = Buffer.from(await pdf.arrayBuffer());
  record("Portal PDF is the issued snapshot", pdf.status === 200 && pdfBytes.subarray(0, 5).toString() === "%PDF-");

  const guessed = await fetch(`${BASE}/review/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa`);
  const guessedHtml = await guessed.text();
  record(
    "Guessed invitation is invalid",
    guessed.status === 200 && guessedHtml.includes("This invitation is no longer valid") && !guessedHtml.includes(SECRET),
  );

  const listed = await json(ownerA.jar, `/api/contracts/${contractBId}/portal`);
  record("Cannot list another organization's invitations", listed.status === 404);

  const acceptRes = await json(new Map(), `/api/contracts/${contractAId}/portal`);
  record("Portal APIs stay org-authenticated", acceptRes.status === 401 || acceptRes.status === 403);

  await db.$disconnect();
  const failed = results.filter((item) => !item.ok);
  console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
  if (failed.length) process.exit(1);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
