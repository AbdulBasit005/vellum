/* One-off customer QA against a running Vellum instance. */
const { PrismaClient } = require("@prisma/client");
const { hash } = require("bcryptjs");

const BASE = process.env.QA_BASE_URL || "http://localhost:3000";
const PASSWORD = "password12";

const results = [];

function record(name, ok, detail) {
  results.push({ name, ok, detail });
  const mark = ok ? "PASS" : "FAIL";
  console.log(`${mark}  ${name}${detail ? ` — ${detail}` : ""}`);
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
  const response = await fetch(`${BASE}${path}`, {
    redirect: "manual",
    ...init,
    headers,
  });
  storeCookies(jar, response);
  return response;
}

async function signIn(email) {
  const jar = new Map();
  const csrfRes = await request(jar, "/api/auth/csrf");
  const csrfJson = await csrfRes.json();
  const body = new URLSearchParams({
    csrfToken: csrfJson.csrfToken,
    email,
    password: PASSWORD,
    callbackUrl: `${BASE}/dashboard`,
    json: "true",
  });
  const signInRes = await request(jar, "/api/auth/callback/credentials", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body,
  });

  if (signInRes.status === 302 || signInRes.status === 307) {
    const location = signInRes.headers.get("location") || "";
    if (location && !location.includes("/sign-in")) {
      await request(jar, location.replace(BASE, "") || "/dashboard");
    }
  }

  const sessionRes = await request(jar, "/api/auth/session");
  const session = await sessionRes.json();
  return { jar, session, signInStatus: signInRes.status };
}

async function signOut(jar) {
  const csrfRes = await request(jar, "/api/auth/csrf");
  const csrfJson = await csrfRes.json();
  return request(jar, "/api/auth/signout", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      csrfToken: csrfJson.csrfToken,
      callbackUrl: `${BASE}/sign-in`,
      json: "true",
    }),
  });
}

async function seed(db) {
  const passwordHash = await hash(PASSWORD, 8);
  const orgA = await db.organization.upsert({
    where: { slug: "qa-northwind" },
    update: { name: "QA Northwind" },
    create: { name: "QA Northwind", slug: "qa-northwind" },
  });
  const orgB = await db.organization.upsert({
    where: { slug: "qa-contoso" },
    update: { name: "QA Contoso" },
    create: { name: "QA Contoso", slug: "qa-contoso" },
  });

  const users = [
    { email: "qa-owner-a@vellum.test", name: "QA Owner A", orgId: orgA.id, role: "OWNER" },
    { email: "qa-admin-a@vellum.test", name: "QA Admin A", orgId: orgA.id, role: "ADMIN" },
    { email: "qa-member-a@vellum.test", name: "QA Member A", orgId: orgA.id, role: "MEMBER" },
    { email: "qa-viewer-a@vellum.test", name: "QA Viewer A", orgId: orgA.id, role: "VIEWER" },
    { email: "qa-owner-b@vellum.test", name: "QA Owner B", orgId: orgB.id, role: "OWNER" },
  ];

  const created = {};
  for (const user of users) {
    const row = await db.user.upsert({
      where: { email: user.email },
      update: { passwordHash, name: user.name },
      create: { email: user.email, name: user.name, passwordHash },
    });
    await db.membership.upsert({
      where: { userId_organizationId: { userId: row.id, organizationId: user.orgId } },
      update: { role: user.role, status: "ACTIVE" },
      create: { userId: row.id, organizationId: user.orgId, role: user.role, status: "ACTIVE" },
    });
    created[user.email] = row;
  }

  let clientA = await db.client.findFirst({
    where: { organizationId: orgA.id, name: "QA Client A", deletedAt: null },
  });
  if (!clientA) {
    clientA = await db.client.create({
      data: {
        organizationId: orgA.id,
        name: "QA Client A",
        company: "Alpha LLC",
        email: "qa-client-a@northwind.test",
        status: "ACTIVE",
      },
    });
  }

  let clientB = await db.client.findFirst({
    where: { organizationId: orgB.id, name: "QA Client B", deletedAt: null },
  });
  if (!clientB) {
    clientB = await db.client.create({
      data: {
        organizationId: orgB.id,
        name: "QA Client B",
        company: "Bravo Holdings",
        email: "qa-client-b@contoso.test",
        notes: "SECRET_NOTE_ORG_B",
        status: "ACTIVE",
      },
    });
  }

  return { orgA, orgB, clientA, clientB, users: created };
}

async function main() {
  const db = new PrismaClient();
  const seedData = await seed(db);

  const unauthClients = await fetch(`${BASE}/clients`, { redirect: "manual" });
  record(
    "Unauthenticated /clients redirects to sign-in",
    [307, 302].includes(unauthClients.status) &&
      (unauthClients.headers.get("location") || "").includes("/sign-in"),
    `${unauthClients.status} ${unauthClients.headers.get("location")}`,
  );

  const unauthApi = await fetch(`${BASE}/api/clients`, { redirect: "manual" });
  const unauthApiBody = await unauthApi.text();
  record(
    "Unauthenticated API is 401",
    unauthApi.status === 401 && unauthApiBody.includes("Sign in to continue"),
    `${unauthApi.status} ${unauthApiBody}`,
  );

  const ownerA = await signIn("qa-owner-a@vellum.test");
  record(
    "Owner A signs in and session includes org",
    Boolean(ownerA.session?.user?.email === "qa-owner-a@vellum.test" && ownerA.session.organizationId),
    JSON.stringify({ status: ownerA.signInStatus, email: ownerA.session?.user?.email, org: ownerA.session?.organizationId }),
  );

  const dashboard = await request(ownerA.jar, "/dashboard");
  record("Signed-in user reaches /dashboard", dashboard.status === 200, String(dashboard.status));

  const dashboardAgain = await request(ownerA.jar, "/dashboard");
  record("Session persists on refresh", dashboardAgain.status === 200, String(dashboardAgain.status));

  const clientsPage = await request(ownerA.jar, "/clients");
  const clientsHtml = await clientsPage.text();
  record(
    "Clients list shows Organization A client",
    clientsPage.status === 200 && clientsHtml.includes("QA Client A") && !clientsHtml.includes("QA Client B"),
    `status=${clientsPage.status} hasA=${clientsHtml.includes("QA Client A")} hasB=${clientsHtml.includes("QA Client B")}`,
  );

  const searchPage = await request(ownerA.jar, "/clients?q=Alpha");
  const searchHtml = await searchPage.text();
  record("Search finds Alpha", searchPage.status === 200 && searchHtml.includes("QA Client A"), String(searchPage.status));

  const missPage = await request(ownerA.jar, "/clients?q=Bravo");
  const missHtml = await missPage.text();
  record(
    "Search does not leak Organization B",
    missPage.status === 200 && !missHtml.includes("QA Client B") && !missHtml.includes("SECRET_NOTE_ORG_B"),
    `hasB=${missHtml.includes("QA Client B")}`,
  );

  const createValid = await request(ownerA.jar, "/api/clients", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      name: "QA Created Client",
      company: "Long Company ".repeat(8).slice(0, 80),
      email: "",
      phone: "+1 (415) 555-0199",
    }),
  });
  const createdJson = await createValid.json();
  record(
    "Create succeeds with empty optional email",
    createValid.status === 201 && createdJson.client?.name === "QA Created Client",
    `${createValid.status} ${createdJson.error || createdJson.client?.id || ""}`,
  );

  const createInvalid = await request(ownerA.jar, "/api/clients", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ name: "X", email: "not-an-email" }),
  });
  record("Create rejects short name / invalid email", createInvalid.status === 400, String(createInvalid.status));

  const duplicate = await request(ownerA.jar, "/api/clients", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ name: "QA Created Client", email: "dup@example.com" }),
  });
  const duplicateJson = await duplicate.json();
  record(
    "Duplicate name is allowed (same-org CRM)",
    duplicate.status === 201,
    `${duplicate.status} ${duplicateJson.error || ""}`,
  );

  const ownDetail = await request(ownerA.jar, `/clients/${seedData.clientA.id}`);
  const ownHtml = await ownDetail.text();
  record(
    "Client details render tabs",
    ownDetail.status === 200 &&
      ["Overview", "Contracts", "Contacts", "Notes", "Documents", "Activity"].every((tab) => ownHtml.includes(tab)),
    String(ownDetail.status),
  );

  const contractsTab = await request(ownerA.jar, `/clients/${seedData.clientA.id}?tab=contracts`);
  const contractsHtml = await contractsTab.text();
  record(
    "Contracts tab is an intentional empty state",
    contractsTab.status === 200 && contractsHtml.includes("No contracts yet"),
    String(contractsTab.status),
  );

  const edit = await request(ownerA.jar, `/api/clients/${seedData.clientA.id}`, {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ name: "QA Client A Edited", company: "Alpha LLC" }),
  });
  const editJson = await edit.json();
  record("Owner can edit own client", edit.status === 200 && editJson.client?.name === "QA Client A Edited", String(edit.status));

  const afterEdit = await request(ownerA.jar, `/api/clients/${seedData.clientA.id}`);
  const afterEditJson = await afterEdit.json();
  record("Edit persists", afterEditJson.client?.name === "QA Client A Edited", afterEditJson.client?.name);

  const crossGet = await request(ownerA.jar, `/api/clients/${seedData.clientB.id}`);
  const crossGetBody = await crossGet.text();
  record(
    "Org A cannot read Org B client via API",
    crossGet.status === 404 && !crossGetBody.includes("QA Client B") && !crossGetBody.includes("SECRET_NOTE_ORG_B"),
    `${crossGet.status} ${crossGetBody}`,
  );

  const crossPage = await request(ownerA.jar, `/clients/${seedData.clientB.id}`);
  const crossPageHtml = await crossPage.text();
  record(
    "Org A cannot open Org B client via URL",
    crossPage.status === 404 && !crossPageHtml.includes("SECRET_NOTE_ORG_B") && !crossPageHtml.includes("qa-client-b@contoso.test"),
    String(crossPage.status),
  );

  const crossPatch = await request(ownerA.jar, `/api/clients/${seedData.clientB.id}`, {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ name: "Hijacked", organizationId: seedData.orgB.id }),
  });
  const crossPatchBody = await crossPatch.text();
  const stillB = await db.client.findUnique({ where: { id: seedData.clientB.id } });
  record(
    "Org A cannot mutate Org B client",
    crossPatch.status === 404 && stillB?.name === "QA Client B" && !crossPatchBody.includes("SECRET_NOTE_ORG_B"),
    `${crossPatch.status} still=${stillB?.name}`,
  );

  const admin = await signIn("qa-admin-a@vellum.test");
  const adminCreate = await request(admin.jar, "/api/clients", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ name: "QA Admin Client" }),
  });
  record("Admin can create clients", adminCreate.status === 201, String(adminCreate.status));

  const member = await signIn("qa-member-a@vellum.test");
  const memberCreate = await request(member.jar, "/api/clients", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ name: "QA Member Client" }),
  });
  record("Member can create clients", memberCreate.status === 201, String(memberCreate.status));

  const viewer = await signIn("qa-viewer-a@vellum.test");
  const viewerList = await request(viewer.jar, "/api/clients");
  const viewerListJson = await viewerList.json();
  record("Viewer can read clients", viewerList.status === 200 && Array.isArray(viewerListJson.items), String(viewerList.status));

  const viewerCreate = await request(viewer.jar, "/api/clients", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ name: "Viewer Should Fail" }),
  });
  record("Viewer cannot create clients", viewerCreate.status === 403, String(viewerCreate.status));

  const viewerEditPage = await request(viewer.jar, `/clients/${seedData.clientA.id}/edit`);
  const viewerEditHtml = await viewerEditPage.text();
  record(
    "Viewer edit page is permission-denied",
    viewerEditPage.status === 200 && viewerEditHtml.includes("You cannot edit clients"),
    String(viewerEditPage.status),
  );

  await signOut(ownerA.jar);
  const afterSignOut = await request(ownerA.jar, "/clients");
  record(
    "Sign out sends protected routes to sign-in",
    [307, 302].includes(afterSignOut.status) && (afterSignOut.headers.get("location") || "").includes("/sign-in"),
    `${afterSignOut.status} ${afterSignOut.headers.get("location")}`,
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
