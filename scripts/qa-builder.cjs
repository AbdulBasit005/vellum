const { PrismaClient } = require("@prisma/client");

const BASE = process.env.QA_BASE_URL || "http://localhost:3000";
const PASSWORD = "password12";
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

async function follow(jar, path) {
  let current = path;
  for (let i = 0; i < 5; i += 1) {
    const response = await request(jar, current);
    if (![301, 302, 307, 308].includes(response.status)) return response;
    const location = response.headers.get("location");
    if (!location) return response;
    current = location.startsWith("http") ? new URL(location).pathname + new URL(location).search : location;
  }
  return request(jar, current);
}

async function main() {
  const db = new PrismaClient();
  const ownerA = await signIn("qa-owner-a@vellum.test");
  record("Sign in", Boolean(ownerA.session?.organizationId));

  const start = await request(ownerA.jar, "/contracts/new");
  const startHtml = await start.text();
  record(
    "Builder starts on template step",
    start.status === 200 && startHtml.includes("1. Template") && startHtml.includes("Create a blank contract"),
  );

  const blank = await request(ownerA.jar, "/contracts/new?blank=1");
  const blankHtml = await blank.text();
  record(
    "Blank contract path skips the builder",
    blank.status === 200 && blankHtml.includes("Create contract") && blankHtml.includes("Use the contract builder"),
  );

  const template = await db.template.findFirst({
    where: { name: { startsWith: "QA MSA" }, deletedAt: null },
    orderBy: { createdAt: "desc" },
    include: { versions: { where: { isImmutable: true }, orderBy: { version: "asc" } } },
  });
  const client = await db.client.findFirst({
    where: { name: { contains: "QA Client A" }, deletedAt: null },
  });

  if (template && template.versions.length && client) {
    const v1 = template.versions[0].version;

    const unpinned = await follow(ownerA.jar, `/contracts/new?templateId=${template.id}`);
    const unpinnedHtml = await unpinned.text();
    record(
      "Missing version pin redirects to the latest published snapshot",
      unpinned.status === 200 && unpinnedHtml.includes("Using") && unpinnedHtml.includes("Select a client"),
    );

    const stale = await follow(
      ownerA.jar,
      `/contracts/new?templateId=${template.id}&templateVersion=99&step=client`,
    );
    const staleHtml = await stale.text();
    record(
      "Unknown version pin falls back to the latest published snapshot",
      stale.status === 200 && staleHtml.includes("Using") && staleHtml.includes("Select a client"),
    );

    const pinned = await follow(
      ownerA.jar,
      `/contracts/new?templateId=${template.id}&templateVersion=${v1}&step=client`,
    );
    const pinnedHtml = await pinned.text();
    record(
      "Pinned version is shown on the client step",
      pinned.status === 200 && pinnedHtml.includes("Using") && pinnedHtml.includes("Select a client"),
    );

    const build = await follow(
      ownerA.jar,
      `/contracts/new?templateId=${template.id}&templateVersion=${v1}&clientId=${client.id}&step=build`,
    );
    const buildHtml = await build.text();
    record(
      "Review step snapshots the pinned version and shows preview",
      build.status === 200 &&
        buildHtml.includes("Create draft") &&
        buildHtml.includes("Preview") &&
        buildHtml.includes("Not live template data"),
    );

    const cross = await follow(
      ownerA.jar,
      `/contracts/new?templateId=${template.id}&clientId=not-a-real-id&step=build`,
    );
    const crossHtml = await cross.text();
    record(
      "Unknown client does not skip to review",
      cross.status === 200 &&
        crossHtml.includes("Select a client") &&
        crossHtml.includes("That client is not in this organization") &&
        !crossHtml.includes("Not live template data"),
    );
  } else {
    record("Pinned version is shown on the client step", false, "missing QA template/client");
    record("Review step snapshots the pinned version and shows preview", false, "missing QA template/client");
    record("Unknown client does not skip to review", false, "missing QA template/client");
  }

  const viewer = await signIn("qa-viewer-a@vellum.test");
  const denied = await request(viewer.jar, "/contracts/new");
  const deniedHtml = await denied.text();
  record(
    "Viewer cannot open the builder",
    denied.status === 200 && deniedHtml.includes("You cannot create contracts"),
  );

  await db.$disconnect();
  const failed = results.filter((item) => !item.ok);
  console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
  if (failed.length) process.exit(1);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
