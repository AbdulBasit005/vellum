const { PrismaClient } = require("@prisma/client");
const { createHash } = require("node:crypto");

const BASE = process.env.QA_BASE_URL || "http://localhost:3000";
const PASSWORD = "password12";
const THIRTY = "Payment is due within 30 days.\n\n[signature: Client]";
const SECRET = "SECRET_SIGN_ORG_B";
const results = [];

function record(name, ok, detail = "") {
  results.push({ name, ok, detail });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? ` — ${detail}` : ""}`);
}

function sha256(buffer) {
  return createHash("sha256").update(buffer).digest("hex");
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
    body: JSON.stringify({ title: `Signature QA ${Date.now()}`, clientId: clientA.id, body: THIRTY }),
  });
  record("Create contract A", createdA.status === 201, String(createdA.status));
  const contractAId = createdA.body.contract?.id;
  await json(ownerA.jar, `/api/contracts/${contractAId}/lifecycle`, {
    method: "POST",
    body: JSON.stringify({ action: "issue" }),
  });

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
    body: JSON.stringify({ signerName: "QA Client A", signerEmail: "qa-client-a@vellum.test" }),
  });
  record("Viewer cannot send invitations", viewerInvite.status === 403);

  const invite = await json(ownerA.jar, `/api/contracts/${contractAId}/portal`, {
    method: "POST",
    body: JSON.stringify({ signerName: "QA Client A", signerEmail: "qa-client-a@vellum.test" }),
  });
  record("Owner can create a signing invitation", invite.status === 201 && Boolean(invite.body.portalPath));
  const token = String(invite.body.portalPath || "").replace("/review/", "");

  const beforeAccept = await json(new Map(), `/review/${token}/signature`, {
    method: "POST",
    body: JSON.stringify({ typedName: "QA Client A", consent: true }),
  });
  record("Cannot sign before accept", beforeAccept.status === 409);

  const accepted = await json(new Map(), `/review/${token}/decision`, {
    method: "POST",
    body: JSON.stringify({ action: "accept" }),
  });
  record("Client can accept without org session", accepted.status === 200 && accepted.body.review?.canSign === true);

  const missingConsent = await json(new Map(), `/review/${token}/signature`, {
    method: "POST",
    body: JSON.stringify({ typedName: "QA Client A" }),
  });
  record("Missing consent is rejected", missingConsent.status === 400);

  const unsignedPdf = await fetch(`${BASE}/review/${token}/pdf`);
  const unsignedBytes = Buffer.from(await unsignedPdf.arrayBuffer());
  const unsignedHash = sha256(unsignedBytes);

  const signed = await json(new Map(), `/review/${token}/signature`, {
    method: "POST",
    body: JSON.stringify({ typedName: "QA Client A", consent: true }),
  });
  record(
    "Valid signer can complete signing",
    signed.status === 200 &&
      signed.body.review?.invitationStatus === "COMPLETED" &&
      !JSON.stringify(signed.body).includes(ownerA.session.organizationId) &&
      !JSON.stringify(signed.body).includes("tokenHash"),
  );

  const signedPdf = await fetch(`${BASE}/review/${token}/pdf`);
  const signedBytes = Buffer.from(await signedPdf.arrayBuffer());
  record(
    "Client receives the signed PDF",
    signedPdf.status === 200 &&
      signedBytes.subarray(0, 5).toString() === "%PDF-" &&
      !unsignedBytes.equals(signedBytes) &&
      sha256(unsignedBytes) === unsignedHash,
  );

  const duplicate = await json(new Map(), `/review/${token}/signature`, {
    method: "POST",
    body: JSON.stringify({ typedName: "QA Client A", consent: true }),
  });
  record("Duplicate signing is rejected", duplicate.status === 409);

  const guessed = await json(new Map(), "/review/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa/signature", {
    method: "POST",
    body: JSON.stringify({ typedName: "QA Client A", consent: true }),
  });
  record("Guessed token cannot sign", guessed.status === 409 || guessed.status === 404);

  const orgSigned = await request(ownerA.jar, `/api/contracts/${contractAId}/signed-pdf?download=1`);
  const orgBytes = Buffer.from(await orgSigned.arrayBuffer());
  record("Organization can download its signed PDF", orgSigned.status === 200 && orgBytes.equals(signedBytes));

  const crossSigned = await request(ownerA.jar, `/api/contracts/${contractBId}/signed-pdf`);
  const crossText = await crossSigned.text();
  record(
    "Cannot download another organization's signed PDF",
    crossSigned.status === 404 && !crossText.includes(SECRET),
  );

  const anonymousOrg = await fetch(`${BASE}/api/contracts/${contractAId}/signed-pdf`);
  record("Signed PDF APIs stay org-authenticated", anonymousOrg.status === 401 || anonymousOrg.status === 403);

  await db.$disconnect();
  const failed = results.filter((item) => !item.ok);
  console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
  if (failed.length) process.exit(1);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
