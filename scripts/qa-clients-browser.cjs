const puppeteer = require("puppeteer-core");
const { PrismaClient } = require("@prisma/client");

const BASE = "http://localhost:3000";
const CHROME = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const PASSWORD = "password12";

const results = [];
const consoleErrors = [];
const networkErrors = [];

function record(name, ok, detail = "") {
  results.push({ name, ok, detail });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? ` — ${detail}` : ""}`);
}

async function attachLogging(page, label) {
  page.on("console", (msg) => {
    if (msg.type() === "error") {
      consoleErrors.push({ label, text: msg.text() });
    }
  });
  page.on("pageerror", (error) => {
    consoleErrors.push({ label, text: error.message });
  });
  page.on("requestfailed", (request) => {
    networkErrors.push({
      label,
      url: request.url(),
      error: request.failure()?.errorText,
    });
  });
  page.on("response", (response) => {
    if (response.status() >= 400 && !response.url().includes("/api/auth/")) {
      networkErrors.push({
        label,
        url: response.url(),
        error: `HTTP ${response.status()}`,
      });
    }
  });
}

async function signIn(browser, email) {
  const context = await browser.createBrowserContext();
  const page = await context.newPage();
  await attachLogging(page, email);
  await page.setViewport({ width: 1280, height: 800 });
  await page.goto(`${BASE}/sign-in`, { waitUntil: "networkidle0" });
  await page.waitForSelector("#email");
  await page.type("#email", email);
  await page.type("#password", PASSWORD);
  await Promise.all([
    page.waitForNavigation({ waitUntil: "networkidle0" }),
    page.click("button[type=submit]"),
  ]);
  return page;
}

async function textHas(page, value) {
  const body = await page.$eval("body", (el) => el.innerText);
  return body.includes(value);
}

async function hasOverflow(page) {
  return page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 2);
}

async function main() {
  const db = new PrismaClient();
  const clientB = await db.client.findFirst({
    where: { name: "QA Client B", deletedAt: null },
    select: { id: true },
  });

  const browser = await puppeteer.launch({
    executablePath: CHROME,
    headless: true,
    args: ["--no-sandbox", "--window-size=1280,800"],
  });

  const owner = await signIn(browser, "qa-owner-a@vellum.test");
  record("1. Sign in lands on /dashboard", owner.url().includes("/dashboard"), owner.url());

  await owner.reload({ waitUntil: "networkidle0" });
  record("1. Refresh keeps the session", owner.url().includes("/dashboard"), owner.url());

  const clientsLink = await owner.$("a[href='/clients']");
  await Promise.all([
    owner.waitForNavigation({ waitUntil: "networkidle0" }),
    clientsLink.click(),
  ]);
  record("2. Clients list opens", owner.url().includes("/clients") && (await textHas(owner, "client")), owner.url());

  await owner.goto(`${BASE}/clients?q=zzzz-nomatch`, { waitUntil: "networkidle0" });
  record("2. Empty search state is intentional", await textHas(owner, "No matching clients"));

  await owner.goto(`${BASE}/clients/new`, { waitUntil: "networkidle0" });
  record("3. Create page loads", await textHas(owner, "Create client"));

  const nameValid = await owner.$eval("#name", (el) => {
    el.value = "";
    return el.checkValidity();
  });
  record("8. Empty required name fails browser validation", nameValid === false);

  await owner.$eval("#email", (el) => {
    el.value = "not-an-email";
  });
  const emailValid = await owner.$eval("#email", (el) => el.checkValidity());
  record("8. Invalid email fails browser validation", emailValid === false);

  const stamp = Date.now();
  const createdName = `Manual QA ${stamp}`;
  const editedName = `${createdName} Edited`;

  await owner.$eval("#name", (el, value) => {
    el.value = value;
  }, createdName);
  await owner.$eval("#company", (el) => {
    el.value = "A Very Long Company Name For Layout Checks LLC";
  });
  await owner.$eval("#email", (el) => {
    el.value = "";
  });
  await owner.$eval("#phone", (el) => {
    el.value = "+1 (415) 555-0199";
  });

  await Promise.all([
    owner.waitForNavigation({ waitUntil: "networkidle0" }),
    owner.click("button[type=submit]"),
  ]);
  const created = owner.url().match(/\/clients\/([^/]+)$/);
  record("3. Successful create opens details", Boolean(created) && (await textHas(owner, createdName)), owner.url());

  const clientId = created?.[1];
  if (clientId) {
    await Promise.all([
      owner.waitForNavigation({ waitUntil: "networkidle0" }),
      owner.click("a[href$='/edit']"),
    ]);
    record("4. Edit page opens", owner.url().endsWith("/edit") && (await textHas(owner, "Save client")));

    await owner.$eval("#name", (el, value) => {
      el.value = value;
    }, editedName);
    await Promise.all([
      owner.waitForNavigation({ waitUntil: "networkidle0" }),
      owner.click("button[type=submit]"),
    ]);
    record("4. Save returns to details", owner.url().includes(`/clients/${clientId}`) && (await textHas(owner, editedName)), owner.url());

    await owner.reload({ waitUntil: "networkidle0" });
    record("7. Edit persists after refresh", await textHas(owner, editedName));

    const tabs = [
      ["overview", "Email"],
      ["contracts", "No contracts yet"],
      ["contacts", "No contacts yet"],
      ["notes", "No notes yet"],
      ["documents", "No documents yet"],
      ["activity", "Client created"],
    ];
    for (const [tab, expected] of tabs) {
      await owner.goto(`${BASE}/clients/${clientId}?tab=${tab}`, { waitUntil: "networkidle0" });
      record(`5–6. ${tab} tab`, await textHas(owner, expected), owner.url());
    }

    await owner.setViewport({ width: 390, height: 844 });
    await owner.goto(`${BASE}/clients`, { waitUntil: "networkidle0" });
    record("9. Clients list does not overflow at 390px", !(await hasOverflow(owner)));
    await owner.goto(`${BASE}/clients/${clientId}`, { waitUntil: "networkidle0" });
    record("9. Client details do not overflow at 390px", !(await hasOverflow(owner)));
    await owner.goto(`${BASE}/clients/new`, { waitUntil: "networkidle0" });
    record("9. Create form does not overflow at 390px", !(await hasOverflow(owner)));
    await owner.setViewport({ width: 1280, height: 800 });

    if (clientB) {
      await owner.goto(`${BASE}/clients/${clientB.id}`, { waitUntil: "networkidle0" });
      const leaked = (await textHas(owner, "QA Client B")) || (await textHas(owner, "SECRET_NOTE_ORG_B"));
      record("11. Cross-org URL is not found", (await textHas(owner, "Client not found")) && !leaked);
    }
  }

  const admin = await signIn(browser, "qa-admin-a@vellum.test");
  await admin.goto(`${BASE}/clients`, { waitUntil: "networkidle0" });
  record("10. Admin can create clients", await textHas(admin, "Create client"));
  await admin.close();

  const member = await signIn(browser, "qa-member-a@vellum.test");
  await member.goto(`${BASE}/clients`, { waitUntil: "networkidle0" });
  record("10. Member can create clients", await textHas(member, "Create client"));
  await member.close();

  const viewer = await signIn(browser, "qa-viewer-a@vellum.test");
  await viewer.goto(`${BASE}/clients`, { waitUntil: "networkidle0" });
  record("10. Viewer list is read-only", !(await textHas(viewer, "Create client")) && (await textHas(viewer, "client")));
  if (clientId) {
    await viewer.goto(`${BASE}/clients/${clientId}`, { waitUntil: "networkidle0" });
    record("10. Viewer has no Edit client action", !(await textHas(viewer, "Edit client")));
    await viewer.goto(`${BASE}/clients/${clientId}/edit`, { waitUntil: "networkidle0" });
    record("10. Viewer edit route is denied", await textHas(viewer, "You cannot edit clients"));
  }
  await viewer.close();

  const realConsole = consoleErrors.filter((item) => {
    const text = item.text;
    if (text.includes("favicon")) return false;
    if (text.includes("net::ERR_ABORTED")) return false;
    if (text.includes("404 (Not Found)")) return false;
    return true;
  });
  const realNetwork = networkErrors.filter((item) => {
    const url = String(item.url);
    const error = String(item.error || "");
    if (url.includes("favicon")) return false;
    if (error.includes("ERR_ABORTED")) return false;
    if (error === "HTTP 404" && url.includes("/clients/")) return false;
    return true;
  });
  record("12. No browser console errors", realConsole.length === 0, JSON.stringify(realConsole.slice(0, 5)));
  record(
    "12. No unexpected failed network requests",
    realNetwork.length === 0,
    JSON.stringify(realNetwork.slice(0, 5)),
  );

  await owner.close();
  await browser.close();
  await db.$disconnect();

  const failed = results.filter((item) => !item.ok);
  console.log(`\n${results.length - failed.length}/${results.length} browser checks passed`);
  if (failed.length) process.exit(1);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
