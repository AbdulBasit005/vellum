const { PrismaClient } = require("@prisma/client");

const BASE = process.env.QA_BASE_URL || "http://localhost:3000";
const PASSWORD = "password12";
const SECRET = "ORG-B-ACTIVITY-SECRET";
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

function leaks(body, value) {
  return JSON.stringify(body).includes(value);
}

async function main() {
  const db = new PrismaClient();
  const ownerA = await signIn("qa-owner-a@vellum.test");
  const ownerB = await signIn("qa-owner-b@vellum.test");
  const viewer = await signIn("qa-viewer-a@vellum.test");
  const member = await signIn("qa-member-a@vellum.test");
  record("Sign in", Boolean(ownerA.session?.organizationId && ownerB.session?.organizationId));

  const stamp = Date.now();
  const createdA = await json(ownerA.jar, "/api/clients", {
    method: "POST",
    body: JSON.stringify({ name: `QA Activity Alpha ${stamp}` }),
  });
  record("Create client A for activity", createdA.status === 201, String(createdA.status));

  const createdB = await json(ownerB.jar, "/api/clients", {
    method: "POST",
    body: JSON.stringify({ name: SECRET }),
  });
  record("Create client B for activity", createdB.status === 201, String(createdB.status));

  const ownerList = await json(ownerA.jar, "/api/activity");
  record("Owner can list activity", ownerList.status === 200, String(ownerList.status));
  record(
    "Owner list includes org A event",
    ownerList.status === 200 && JSON.stringify(ownerList.body).includes(`QA Activity Alpha ${stamp}`),
  );
  record("Owner list does not include org B secret", !leaks(ownerList.body, SECRET));
  record("Owner list omits organizationId", !leaks(ownerList.body, ownerA.session.organizationId));

  const spoofed = await json(
    ownerA.jar,
    `/api/activity?organizationId=${encodeURIComponent(ownerB.session.organizationId)}`,
  );
  record("organizationId query does not change tenant", spoofed.status === 200 && !leaks(spoofed.body, SECRET));

  const viewerList = await json(viewer.jar, "/api/activity");
  record("Viewer can list activity", viewerList.status === 200);

  const memberList = await json(member.jar, "/api/activity");
  record("Member cannot list activity", memberList.status === 403);

  const filtered = await json(ownerA.jar, "/api/activity?action=client.created");
  record(
    "Action filter returns only client.created",
    filtered.status === 200 &&
      Array.isArray(filtered.body.items) &&
      filtered.body.items.every((item) => item.action === "client.created"),
  );

  const ownerPage = await request(ownerA.jar, "/activity");
  const ownerHtml = await ownerPage.text();
  record("Owner activity page loads", ownerPage.status === 200 && ownerHtml.includes("Activity"));
  record("Owner activity page is read-only", !/edit activity|delete activity|clear history/i.test(ownerHtml));

  const memberPage = await request(member.jar, "/activity");
  const memberHtml = await memberPage.text();
  record(
    "Member activity page is denied",
    memberPage.status === 200 && memberHtml.includes("You do not have permission to view activity"),
  );

  const viewerPage = await request(viewer.jar, "/activity");
  record("Viewer activity page loads", viewerPage.status === 200 && (await viewerPage.text()).includes("Activity"));

  const patch = await json(ownerA.jar, "/api/activity", { method: "PATCH", body: "{}" });
  record("Activity API has no update", patch.status === 405 || patch.status === 400);

  const del = await json(ownerA.jar, "/api/activity", { method: "DELETE" });
  record("Activity API has no delete", del.status === 405 || del.status === 400);

  const failed = results.filter((item) => !item.ok);
  console.log(`\n${results.length - failed.length}/${results.length} passed`);
  await db.$disconnect();
  process.exit(failed.length ? 1 : 0);
}

main().catch(async (error) => {
  console.error(error);
  process.exit(1);
});
