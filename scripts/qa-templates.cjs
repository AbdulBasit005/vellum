const { PrismaClient } = require("@prisma/client");
const { hash } = require("bcryptjs");

const BASE = process.env.QA_BASE_URL || "http://localhost:3000";
const PASSWORD = "password12";
const SECRET = "QA Template Bravo Secret";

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
    where: { organizationId: orgA.id, deletedAt: null, name: { contains: "QA Client A" } },
  });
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

  let templateB = await db.template.findFirst({
    where: { organizationId: orgB.id, name: SECRET, deletedAt: null },
  });
  if (!templateB) {
    templateB = await db.template.create({
      data: {
        organizationId: orgB.id,
        name: SECRET,
        body: "SECRET_TEMPLATE_BODY",
        status: "PUBLISHED",
        isPublished: true,
        currentVersion: 1,
      },
    });
    await db.templateVersion.create({
      data: {
        organizationId: orgB.id,
        templateId: templateB.id,
        version: 1,
        name: SECRET,
        body: "SECRET_TEMPLATE_BODY",
        isImmutable: true,
      },
    });
  }

  let longClient = await db.client.findFirst({
    where: { organizationId: orgA.id, deletedAt: null, name: "QA Long Name Client" },
  });
  if (!longClient) {
    longClient = await db.client.create({
      data: {
        organizationId: orgA.id,
        name: "QA Long Name Client",
        company: "Northwind International Holdings and Advisory Partners Limited Liability Company",
        email: "legal@northwind-international-holdings.test",
        status: "ACTIVE",
      },
    });
  }

  return { orgA, orgB, clientA, longClient, templateB };
}

async function main() {
  const db = new PrismaClient();
  const seedData = await seed(db);
  const stamp = Date.now();
  const name = `QA MSA ${stamp}`;

  const unauthPage = await fetch(`${BASE}/templates`, { redirect: "manual" });
  record(
    "Unauthenticated /templates redirects",
    [307, 302].includes(unauthPage.status) && (unauthPage.headers.get("location") || "").includes("/sign-in"),
    `${unauthPage.status} ${unauthPage.headers.get("location")}`,
  );

  const unauthApi = await fetch(`${BASE}/api/templates`);
  const unauthApiBody = await unauthApi.text();
  record(
    "Unauthenticated API is 401",
    unauthApi.status === 401 && unauthApiBody.includes("Sign in to continue"),
    unauthApiBody,
  );

  const ownerA = await signIn("qa-owner-a@vellum.test");
  record(
    "1. Sign in lands with org session",
    ownerA.session?.user?.email === "qa-owner-a@vellum.test" && Boolean(ownerA.session.organizationId),
  );
  const dashboard = await request(ownerA.jar, "/dashboard");
  const dashboardAgain = await request(ownerA.jar, "/dashboard");
  record("1. Dashboard loads", dashboard.status === 200, String(dashboard.status));
  record("1. Refresh keeps session", dashboardAgain.status === 200, String(dashboardAgain.status));

  const emptySearch = await request(ownerA.jar, "/templates?q=zzzz-nomatch");
  const emptyHtml = await emptySearch.text();
  record(
    "2/12. Empty search state",
    emptySearch.status === 200 && emptyHtml.includes("No matching templates"),
  );

  const createPage = await request(ownerA.jar, "/templates/new");
  const createHtml = await createPage.text();
  record("3. Create page loads", createPage.status === 200 && createHtml.includes("Create template"));
  record(
    "3. Name is required on the create form",
    createHtml.includes('id="name"') && createHtml.includes("required"),
  );

  const invalid = await request(ownerA.jar, "/api/templates", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ name: "X" }),
  });
  record("3/12. Invalid name rejected", invalid.status === 400, String(invalid.status));

  const plantedOrg = await request(ownerA.jar, "/api/templates", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      name: `QA Planted ${stamp}`,
      organizationId: seedData.orgB.id,
      body: "Should stay in Organization A",
    }),
  });
  const plantedOrgJson = await plantedOrg.json();
  record(
    "8. Client-supplied organizationId is ignored",
    plantedOrg.status === 201 && plantedOrgJson.template?.organizationId === seedData.orgA.id,
    plantedOrgJson.template?.organizationId,
  );

  const created = await request(ownerA.jar, "/api/templates", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      name,
      description: "Master services for QA",
      category: "Services",
      jurisdiction: "England and Wales",
      body: "Agreement between {{company.name}} and {{client.name}} for {{contract.title}}.",
    }),
  });
  const createdJson = await created.json();
  const templateId = createdJson.template?.id;
  record(
    "3. Create succeeds for Organization A",
    created.status === 201 && createdJson.template?.organizationId === seedData.orgA.id,
    `${created.status} org=${createdJson.template?.organizationId}`,
  );

  const list = await request(ownerA.jar, `/templates?q=${encodeURIComponent("QA MSA")}`);
  const listHtml = await list.text();
  record(
    "2. List shows created row and not Org B secret",
    list.status === 200 && listHtml.includes(name) && !listHtml.includes(SECRET),
  );

  const categorySearch = await request(ownerA.jar, "/templates?q=Services");
  const categoryHtml = await categorySearch.text();
  record(
    "2. Search matches category",
    categorySearch.status === 200 && categoryHtml.includes(name),
  );

  const draftFilter = await request(ownerA.jar, "/templates?status=DRAFT");
  const draftFilterHtml = await draftFilter.text();
  record(
    "2. Status filter renders drafts and not Org B secret",
    draftFilter.status === 200 && draftFilterHtml.includes(name) && !draftFilterHtml.includes(SECRET),
  );

  const publishedFilter = await request(ownerA.jar, "/templates?status=PUBLISHED");
  const publishedFilterHtml = await publishedFilter.text();
  record(
    "2. Published filter never lists Org B secret",
    publishedFilter.status === 200 && !publishedFilterHtml.includes(SECRET),
  );

  if (templateId) {
    const tabs = [
      ["overview", "England and Wales"],
      ["body", "{{company.name}}"],
      ["variables", "Built-in variables"],
      ["clauses", "No clauses yet"],
      ["versions", "Editable draft"],
      ["activity", "Template created"],
    ];
    for (const [tab, expected] of tabs) {
      const page = await request(ownerA.jar, `/templates/${templateId}?tab=${tab}`);
      const html = await page.text();
      record(`4. ${tab} tab`, page.status === 200 && html.includes(expected), expected);
    }

    const draftEditEarly = await request(ownerA.jar, `/api/templates/${templateId}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        name,
        description: "Master services for QA — edited",
        category: "Services",
        jurisdiction: "England and Wales",
        body: "Agreement between {{company.name}} and {{client.name}} for {{contract.title}}.",
      }),
    });
    record("5. Draft edit saves", draftEditEarly.status === 200, String(draftEditEarly.status));
    const afterEdit = await request(ownerA.jar, `/api/templates/${templateId}`);
    const afterEditJson = await afterEdit.json();
    record(
      "5. Edit persists on refresh",
      afterEditJson.template?.description === "Master services for QA — edited",
    );
    const editPage = await request(ownerA.jar, `/templates/${templateId}/edit`);
    const editHtml = await editPage.text();
    record("5. Edit page loads draft", editPage.status === 200 && editHtml.includes("Save draft"));

    const variable = await request(ownerA.jar, `/api/templates/${templateId}/variables`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        key: "retainer",
        label: "Retainer",
        source: "CUSTOM",
        defaultValue: "Yes",
        required: false,
      }),
    });
    record("3. Add custom variable", variable.status === 201, String(variable.status));

    const invalidVariable = await request(ownerA.jar, `/api/templates/${templateId}/variables`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ key: "1bad", label: "Bad", source: "CUSTOM" }),
    });
    record("3/9. Invalid variable key rejected", invalidVariable.status === 400, String(invalidVariable.status));

    const clause = await request(ownerA.jar, `/api/templates/${templateId}/clauses`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        key: "confidentiality",
        title: "Confidentiality",
        body: "Each party will keep confidential information secret.",
        isRequired: true,
      }),
    });
    record("3. Add required clause", clause.status === 201, String(clause.status));

    const published = await request(ownerA.jar, `/api/templates/${templateId}/lifecycle`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ action: "publish" }),
    });
    const publishedJson = await published.json();
    record("6. Publish template", published.status === 200 && publishedJson.template?.status === "PUBLISHED");

    const blockedEdit = await request(ownerA.jar, `/api/templates/${templateId}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name, body: "Should not write" }),
    });
    record("6. Published template cannot be edited", blockedEdit.status === 409, String(blockedEdit.status));

    const contractRes = await request(ownerA.jar, "/api/contracts", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        title: `From template ${stamp}`,
        clientId: seedData.clientA.id,
        templateId,
      }),
    });
    const contractJson = await contractRes.json();
    const contractId = contractJson.contract?.id;
    record("Create contract from published template", contractRes.status === 201, String(contractRes.status));

    const original = contractId
      ? await db.contractVersion.findFirst({ where: { contractId, version: 1 } })
      : null;
    record(
      "Contract snapshot includes client, company, and required clause",
      Boolean(original?.body?.includes("QA Northwind")) &&
        Boolean(original?.body?.includes(seedData.clientA.name)) &&
        Boolean(original?.body?.includes("Confidentiality")) &&
        original?.templateVersion === 1,
    );

    const revised = await request(ownerA.jar, `/api/templates/${templateId}/lifecycle`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ action: "revise" }),
    });
    record("6. Create new template version", revised.status === 200, String(revised.status));

    const draftEdit = await request(ownerA.jar, `/api/templates/${templateId}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        name,
        body: "REVISED TEMPLATE BODY MUST NOT LEAK INTO OLD CONTRACTS",
      }),
    });
    record("6. Draft v2 can be edited", draftEdit.status === 200, String(draftEdit.status));

    const versionOne = await db.templateVersion.findFirst({
      where: { templateId, version: 1 },
    });
    const versionTwo = await db.templateVersion.findFirst({
      where: { templateId, version: 2 },
    });
    record(
      "6. Previous template version is preserved, not overwritten",
      versionOne?.isImmutable === true &&
        Boolean(versionOne?.body?.includes("{{company.name}}")) &&
        versionTwo?.isImmutable === false &&
        versionTwo?.body?.includes("REVISED TEMPLATE BODY"),
    );

    const still = contractId
      ? await db.contractVersion.findFirst({ where: { contractId, version: 1 } })
      : null;
    record(
      "Critical. Existing contract body is unchanged after template revise",
      still?.body === original?.body && still?.templateVersion === 1 && !still?.body?.includes("REVISED TEMPLATE BODY"),
    );

    const second = await request(ownerA.jar, "/api/contracts", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        title: `Still v1 ${stamp}`,
        clientId: seedData.clientA.id,
        templateId,
      }),
    });
    const secondJson = await second.json();
    const secondSnap = secondJson.contract?.id
      ? await db.contractVersion.findFirst({ where: { contractId: secondJson.contract.id, version: 1 } })
      : null;
    record(
      "Critical. New contracts still use last published snapshot while v2 is draft",
      second.status === 201 &&
        secondSnap?.templateVersion === 1 &&
        !secondSnap?.body?.includes("REVISED TEMPLATE BODY"),
    );

    const newContractPage = await request(ownerA.jar, `/contracts/new?templateId=${templateId}`);
    const newContractHtml = await newContractPage.text();
    record(
      "Create-contract page can start from template",
      newContractPage.status === 200 && newContractHtml.includes("Later template edits"),
    );
  }

  const longParagraph = `${"The provider shall perform the services with reasonable skill and care. ".repeat(40)}END_OF_LONG_BODY`;
  const longName = `QA Long Template Name ${stamp} for International Professional Services Agreements`;
  const longTemplate = await request(ownerA.jar, "/api/templates", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      name: longName,
      description: "Long-content QA",
      category: "Very Long Category Name For Layout",
      body: longParagraph,
    }),
  });
  const longJson = await longTemplate.json();
  const longId = longJson.template?.id;
  record("10. Long template creates", longTemplate.status === 201, String(longTemplate.status));
  if (longId) {
    const longClause = await request(ownerA.jar, `/api/templates/${longId}/clauses`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        key: "long.clause",
        title: "Limitation of Liability for Indirect Consequential Special Incidental and Punitive Damages",
        body: longParagraph,
        isRequired: true,
      }),
    });
    record("10. Long clause name accepted", longClause.status === 201, String(longClause.status));
    const longDetail = await request(ownerA.jar, `/templates/${longId}?tab=body`);
    const longDetailHtml = await longDetail.text();
    record(
      "10. Long body renders with wrap/scroll",
      longDetail.status === 200 &&
        longDetailHtml.includes("END_OF_LONG_BODY") &&
        longDetailHtml.includes("overflow-x-auto") &&
        longDetailHtml.includes("break-words"),
    );
    const longList = await request(ownerA.jar, `/templates?q=${encodeURIComponent("Long Template Name")}`);
    record("10. Long name appears in list", (await longList.text()).includes("QA Long Template Name"));
  }

  const varBody = [
    "Client: {{client.name}} / {{client.company}} / {{client.email}}",
    "Provider: {{company.name}}",
    "Contract: {{contract.title}} | {{contract.value}} | {{contract.startDate}} | {{contract.endDate}}",
    "Unknown: {{client_name}} {{client_company}} {{currency}} {{provider_name}} {{start_date}}",
    "Custom: {{noticePeriod}}",
  ].join("\n");
  const varTemplate = await request(ownerA.jar, "/api/templates", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      name: `QA Variables ${stamp}`,
      body: varBody,
    }),
  });
  const varJson = await varTemplate.json();
  const varId = varJson.template?.id;
  record("9. Variables template creates", varTemplate.status === 201);
  if (varId) {
    const requiredVar = await request(ownerA.jar, `/api/templates/${varId}/variables`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        key: "noticePeriod",
        label: "Notice period",
        source: "CUSTOM",
        required: true,
      }),
    });
    record("9. Required custom variable added", requiredVar.status === 201);
    const publishedVars = await request(ownerA.jar, `/api/templates/${varId}/lifecycle`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ action: "publish" }),
    });
    record("9. Variables template published", publishedVars.status === 200);

    const missingRequired = await request(ownerA.jar, "/api/contracts", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        title: `Missing vars ${stamp}`,
        clientId: seedData.longClient.id,
        templateId: varId,
      }),
    });
    record(
      "9. Missing required custom variable is rejected",
      missingRequired.status === 409,
      String(missingRequired.status),
    );

    const longValue = "A".repeat(180);
    const withVars = await request(ownerA.jar, "/api/contracts", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        title: `Variable fill ${stamp}`,
        clientId: seedData.longClient.id,
        value: "1500.00",
        currency: "USD",
        startDate: "2026-09-01",
        endDate: "2027-08-31",
        templateId: varId,
        customVariables: { noticePeriod: longValue },
      }),
    });
    const withVarsJson = await withVars.json();
    const filled = withVarsJson.contract?.id
      ? await db.contractVersion.findFirst({ where: { contractId: withVarsJson.contract.id, version: 1 } })
      : null;
    record("9. Contract from variables template creates", withVars.status === 201, String(withVars.status));
    record(
      "9. Dotted builtins are replaced",
      Boolean(filled?.body?.includes("QA Long Name Client")) &&
        Boolean(filled?.body?.includes("Northwind International Holdings")) &&
        Boolean(filled?.body?.includes("QA Northwind")) &&
        Boolean(filled?.body?.includes("Variable fill")) &&
        Boolean(filled?.body?.includes("$1,500.00")),
    );
    record(
      "9. Unknown underscore tokens are left intact",
      Boolean(filled?.body?.includes("{{client_name}}")) &&
        Boolean(filled?.body?.includes("{{currency}}")) &&
        Boolean(filled?.body?.includes("{{provider_name}}")),
    );
    record("9. Long custom values survive", Boolean(filled?.body?.includes(longValue)));
  }

  const crossApi = await request(ownerA.jar, `/api/templates/${seedData.templateB.id}`);
  const crossApiBody = await crossApi.text();
  record(
    "8. Org A cannot read Org B template via API",
    crossApi.status === 404 && !crossApiBody.includes(SECRET) && !crossApiBody.includes("SECRET_TEMPLATE_BODY"),
    `${crossApi.status} ${crossApiBody}`,
  );

  const crossPatch = await request(ownerA.jar, `/api/templates/${seedData.templateB.id}`, {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ name: "Hijacked", body: "nope" }),
  });
  const crossPatchBody = await crossPatch.text();
  record(
    "8. Org A cannot edit Org B template",
    crossPatch.status === 404 && !crossPatchBody.includes(SECRET),
  );

  const crossVar = await request(ownerA.jar, `/api/templates/${seedData.templateB.id}/variables`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ key: "planted", label: "Planted", source: "CUSTOM" }),
  });
  record("8. Org A cannot add variables to Org B template", crossVar.status === 404, String(crossVar.status));

  const crossPage = await request(ownerA.jar, `/templates/${seedData.templateB.id}`);
  const crossPageHtml = await crossPage.text();
  record(
    "8/12. Org A template URL is not found",
    crossPage.status === 404 &&
      crossPageHtml.includes("Template not found") &&
      !crossPageHtml.includes(SECRET) &&
      !crossPageHtml.includes("SECRET_TEMPLATE_BODY"),
    String(crossPage.status),
  );

  const searchSecret = await request(ownerA.jar, `/templates?q=${encodeURIComponent("Bravo")}`);
  const searchSecretHtml = await searchSecret.text();
  record("8. Search does not leak Org B templates", searchSecret.status === 200 && !searchSecretHtml.includes(SECRET));

  const plantedContract = await request(ownerA.jar, "/api/contracts", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      title: "Planted from B template",
      clientId: seedData.clientA.id,
      templateId: seedData.templateB.id,
    }),
  });
  const plantedBody = await plantedContract.text();
  record(
    "8. Cannot create a contract from Org B template",
    plantedContract.status === 404 && !plantedBody.includes(SECRET),
  );

  const admin = await signIn("qa-admin-a@vellum.test");
  const adminCreate = await request(admin.jar, "/api/templates", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ name: `QA Admin Template ${stamp}` }),
  });
  record("7. Admin can create templates", adminCreate.status === 201, String(adminCreate.status));

  const member = await signIn("qa-member-a@vellum.test");
  const memberCreate = await request(member.jar, "/api/templates", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ name: `QA Member Template ${stamp}` }),
  });
  record("7. Member can create templates", memberCreate.status === 201, String(memberCreate.status));

  const viewer = await signIn("qa-viewer-a@vellum.test");
  const viewerList = await request(viewer.jar, "/api/templates");
  const viewerListJson = await viewerList.json();
  record("7. Viewer can read templates", viewerList.status === 200 && Array.isArray(viewerListJson.items));

  const viewerPage = await request(viewer.jar, "/templates");
  const viewerPageHtml = await viewerPage.text();
  record(
    "7. Viewer list is read-only",
    viewerPage.status === 200 && !viewerPageHtml.includes(">Create template<"),
  );

  const viewerCreate = await request(viewer.jar, "/api/templates", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ name: "Viewer Should Fail" }),
  });
  record("7/12. Viewer cannot create templates", viewerCreate.status === 403, String(viewerCreate.status));

  if (templateId) {
    const viewerEdit = await request(viewer.jar, `/templates/${templateId}/edit`);
    const viewerEditHtml = await viewerEdit.text();
    record(
      "7/12. Viewer edit route is denied",
      viewerEdit.status === 200 && viewerEditHtml.includes("You cannot edit templates"),
    );
  }

  await db.$disconnect();
  const failed = results.filter((item) => !item.ok);
  console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
  if (failed.length) {
    for (const item of failed) console.log(`  FAIL  ${item.name}${item.detail ? ` — ${item.detail}` : ""}`);
    process.exit(1);
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
