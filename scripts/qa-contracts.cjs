const { PrismaClient } = require("@prisma/client");
const { hash } = require("bcryptjs");

const BASE = process.env.QA_BASE_URL || "http://localhost:3000";
const PASSWORD = "password12";
const SECRET = "QA Contract Bravo Secret";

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
  const signInRes = await request(jar, "/api/auth/callback/credentials", {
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
  const sessionRes = await request(jar, "/api/auth/session");
  return { jar, session: await sessionRes.json(), signInStatus: signInRes.status };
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

  for (const user of [
    { email: "qa-owner-a@vellum.test", name: "QA Owner A", orgId: orgA.id, role: "OWNER" },
    { email: "qa-admin-a@vellum.test", name: "QA Admin A", orgId: orgA.id, role: "ADMIN" },
    { email: "qa-member-a@vellum.test", name: "QA Member A", orgId: orgA.id, role: "MEMBER" },
    { email: "qa-viewer-a@vellum.test", name: "QA Viewer A", orgId: orgA.id, role: "VIEWER" },
    { email: "qa-owner-b@vellum.test", name: "QA Owner B", orgId: orgB.id, role: "OWNER" },
  ]) {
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
  }

  let clientA = await db.client.findFirst({
    where: { organizationId: orgA.id, name: "QA Client A Edited", deletedAt: null },
  });
  if (!clientA) {
    clientA = await db.client.findFirst({
      where: { organizationId: orgA.id, name: "QA Client A", deletedAt: null },
    });
  }
  if (!clientA) {
    clientA = await db.client.create({
      data: {
        organizationId: orgA.id,
        name: "QA Client A",
        company: "Alpha LLC",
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
        notes: "SECRET_NOTE_ORG_B",
        status: "ACTIVE",
      },
    });
  }

  let contractB = await db.contract.findFirst({
    where: { organizationId: orgB.id, title: SECRET, deletedAt: null },
  });
  if (!contractB) {
    contractB = await db.contract.create({
      data: {
        organizationId: orgB.id,
        clientId: clientB.id,
        title: SECRET,
        description: "SECRET_CONTRACT_ORG_B",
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
        body: "SECRET_BODY_ORG_B",
        clientName: "QA Client B",
        organizationName: "QA Contoso",
      },
    });
  }

  return { orgA, orgB, clientA, clientB, contractB };
}

async function main() {
  const db = new PrismaClient();
  const seedData = await seed(db);
  const stamp = Date.now();
  const title = `QA Lifecycle ${stamp}`;
  const edited = `${title} Edited`;

  const unauthPage = await fetch(`${BASE}/contracts`, { redirect: "manual" });
  record(
    "9. Unauthenticated /contracts redirects",
    [307, 302].includes(unauthPage.status) && (unauthPage.headers.get("location") || "").includes("/sign-in"),
    `${unauthPage.status} ${unauthPage.headers.get("location")}`,
  );

  const unauthApi = await fetch(`${BASE}/api/contracts`);
  const unauthApiBody = await unauthApi.text();
  record(
    "9. Unauthenticated API is 401",
    unauthApi.status === 401 && unauthApiBody.includes("Sign in to continue"),
    unauthApiBody,
  );

  const ownerA = await signIn("qa-owner-a@vellum.test");
  record(
    "1. Sign in lands with org session",
    ownerA.session?.user?.email === "qa-owner-a@vellum.test" && Boolean(ownerA.session.organizationId),
    ownerA.session?.user?.email,
  );

  const dashboard = await request(ownerA.jar, "/dashboard");
  const dashboardAgain = await request(ownerA.jar, "/dashboard");
  record("1. Dashboard loads", dashboard.status === 200, String(dashboard.status));
  record("1. Refresh keeps session", dashboardAgain.status === 200, String(dashboardAgain.status));

  const emptySearch = await request(ownerA.jar, "/contracts?q=zzzz-nomatch");
  const emptyHtml = await emptySearch.text();
  record("2/9. Empty search state", emptySearch.status === 200 && emptyHtml.includes("No matching contracts"));

  const createPage = await request(ownerA.jar, "/contracts/new");
  const createHtml = await createPage.text();
  record(
    "3. Create page lists Organization A client only",
    createPage.status === 200 && createHtml.includes(seedData.clientA.name) && !createHtml.includes("QA Client B"),
  );

  const invalid = await request(ownerA.jar, "/api/contracts", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ title: "X", clientId: seedData.clientA.id, value: "12.345" }),
  });
  record("3/9. Invalid title/value rejected", invalid.status === 400, String(invalid.status));

  const planted = await request(ownerA.jar, "/api/contracts", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      title: "Planted In B",
      clientId: seedData.clientB.id,
      organizationId: seedData.orgB.id,
    }),
  });
  const plantedBody = await planted.text();
  record(
    "7. Cannot attach Organization B client",
    planted.status === 404 && !plantedBody.includes(SECRET),
    `${planted.status} ${plantedBody}`,
  );

  const created = await request(ownerA.jar, "/api/contracts", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      title,
      clientId: seedData.clientA.id,
      description: "Retainer for advisory work",
      value: "1500.00",
      currency: "USD",
      startDate: "2026-09-01",
      endDate: "2027-08-31",
      paymentTerms: "Net 30",
    }),
  });
  const createdJson = await created.json();
  const contractId = createdJson.contract?.id;
  record(
    "3. Create succeeds for Organization A",
    created.status === 201 &&
      createdJson.contract?.organizationId === seedData.orgA.id &&
      createdJson.contract?.client?.name,
    `${created.status} org=${createdJson.contract?.organizationId}`,
  );

  const list = await request(ownerA.jar, `/contracts?q=${encodeURIComponent("QA Lifecycle")}`);
  const listHtml = await list.text();
  record(
    "2. List shows created row and not Contract B",
    list.status === 200 && listHtml.includes(title) && !listHtml.includes(SECRET),
  );

  const filtered = await request(ownerA.jar, "/contracts?status=DRAFT&sort=title&dir=asc");
  record("2. Status/sort filters render", filtered.status === 200, String(filtered.status));

  if (contractId) {
    const tabs = [
      ["overview", "Agreement notes"],
      ["parties", "Provider"],
      ["financials", "Payment terms"],
      ["timeline", "Created"],
      ["versions", "Editable draft"],
      ["activity", "Contract created"],
    ];
    for (const [tab, expected] of tabs) {
      const page = await request(ownerA.jar, `/contracts/${contractId}?tab=${tab}`);
      const html = await page.text();
      record(`4. ${tab} tab`, page.status === 200 && html.includes(expected), expected);
    }

    const editedRes = await request(ownerA.jar, `/api/contracts/${contractId}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        title: edited,
        clientId: seedData.clientA.id,
        value: "1750.50",
        currency: "USD",
        paymentTerms: "Net 15",
      }),
    });
    const editedJson = await editedRes.json();
    record("5. Draft edit saves", editedRes.status === 200 && editedJson.contract?.title === edited, String(editedRes.status));

    const afterEdit = await request(ownerA.jar, `/api/contracts/${contractId}`);
    const afterEditJson = await afterEdit.json();
    record("5. Edit persists", afterEditJson.contract?.title === edited && afterEditJson.contract?.valueCents === 175050);

    const issued = await request(ownerA.jar, `/api/contracts/${contractId}/lifecycle`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ action: "issue" }),
    });
    const issuedJson = await issued.json();
    record("Lifecycle. Issue version → Active", issued.status === 200 && issuedJson.contract?.status === "ACTIVE");

    const blockedEdit = await request(ownerA.jar, `/api/contracts/${contractId}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ title: "Should Fail", clientId: seedData.clientA.id }),
    });
    record("Lifecycle. Issued contract cannot be edited", blockedEdit.status === 409, String(blockedEdit.status));

    const activity = await request(ownerA.jar, `/contracts/${contractId}?tab=activity`);
    const activityHtml = await activity.text();
    record(
      "Lifecycle. Activity shows create, edit, and issue",
      activityHtml.includes("Contract created") &&
        activityHtml.includes("Draft edited") &&
        activityHtml.includes("Version issued"),
    );

    const versions = await request(ownerA.jar, `/contracts/${contractId}?tab=versions`);
    const versionsHtml = await versions.text();
    record("Lifecycle. Issued version is immutable", versionsHtml.includes("Immutable"));
  }

  const crossApi = await request(ownerA.jar, `/api/contracts/${seedData.contractB.id}`);
  const crossApiBody = await crossApi.text();
  record(
    "7. Org A cannot read Org B contract via API",
    crossApi.status === 404 && !crossApiBody.includes(SECRET) && !crossApiBody.includes("SECRET_BODY_ORG_B"),
    `${crossApi.status} ${crossApiBody}`,
  );

  const crossPage = await request(ownerA.jar, `/contracts/${seedData.contractB.id}`);
  const crossPageHtml = await crossPage.text();
  record(
    "7/9. Org A contract URL is not found",
    crossPage.status === 404 &&
      crossPageHtml.includes("Contract not found") &&
      !crossPageHtml.includes(SECRET) &&
      !crossPageHtml.includes("SECRET_BODY_ORG_B"),
    String(crossPage.status),
  );

  const admin = await signIn("qa-admin-a@vellum.test");
  const adminCreate = await request(admin.jar, "/api/contracts", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ title: `QA Admin Contract ${stamp}`, clientId: seedData.clientA.id }),
  });
  record("6. Admin can create contracts", adminCreate.status === 201, String(adminCreate.status));

  const member = await signIn("qa-member-a@vellum.test");
  const memberCreate = await request(member.jar, "/api/contracts", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ title: `QA Member Contract ${stamp}`, clientId: seedData.clientA.id }),
  });
  record("6. Member can create contracts", memberCreate.status === 201, String(memberCreate.status));

  const viewer = await signIn("qa-viewer-a@vellum.test");
  const viewerList = await request(viewer.jar, "/api/contracts");
  const viewerListJson = await viewerList.json();
  record("6. Viewer can read contracts", viewerList.status === 200 && Array.isArray(viewerListJson.items));

  const viewerCreate = await request(viewer.jar, "/api/contracts", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ title: "Viewer Should Fail", clientId: seedData.clientA.id }),
  });
  record("6. Viewer cannot create contracts", viewerCreate.status === 403, String(viewerCreate.status));

  if (contractId) {
    const viewerEdit = await request(viewer.jar, `/contracts/${contractId}/edit`);
    const viewerEditHtml = await viewerEdit.text();
    record(
      "6/9. Viewer edit route is denied",
      viewerEdit.status === 200 && viewerEditHtml.includes("You cannot edit contracts"),
    );
    const viewerIssue = await request(viewer.jar, `/api/contracts/${contractId}/lifecycle`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ action: "issue" }),
    });
    record("6. Viewer cannot change status", viewerIssue.status === 403, String(viewerIssue.status));
  }

  await db.$disconnect();
  const failed = results.filter((item) => !item.ok);
  console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
  if (failed.length) process.exit(1);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
