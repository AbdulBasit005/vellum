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
    if (msg.type() === "error") consoleErrors.push({ label, text: msg.text() });
  });
  page.on("pageerror", (error) => {
    consoleErrors.push({ label, text: error.message });
  });
  page.on("requestfailed", (request) => {
    networkErrors.push({ label, url: request.url(), error: request.failure()?.errorText });
  });
  page.on("response", (response) => {
    if (response.status() >= 400 && !response.url().includes("/api/auth/")) {
      networkErrors.push({ label, url: response.url(), error: `HTTP ${response.status()}` });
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
  const template = await db.template.findFirst({
    where: { name: { startsWith: "QA MSA" }, deletedAt: null },
    orderBy: { createdAt: "desc" },
    include: { versions: { where: { isImmutable: true }, orderBy: { version: "asc" } } },
  });
  const client = await db.client.findFirst({
    where: { name: { contains: "QA Client A" }, deletedAt: null },
  });

  const browser = await puppeteer.launch({
    executablePath: CHROME,
    headless: true,
    args: ["--no-sandbox", "--window-size=1280,800"],
  });

  const owner = await signIn(browser, "qa-owner-a@vellum.test");
  record("Sign in", owner.url().includes("/dashboard"), owner.url());

  await owner.setViewport({ width: 390, height: 844 });
  await owner.goto(`${BASE}/contracts/new`, { waitUntil: "networkidle0" });
  record("Mobile template step has no overflow", !(await hasOverflow(owner)));
  record("Mobile template step is usable", await textHas(owner, "Select a published template"));

  await owner.goto(`${BASE}/contracts/new?blank=1`, { waitUntil: "networkidle0" });
  record("Mobile blank path has no overflow", !(await hasOverflow(owner)));

  if (!template?.versions.length || !client) {
    record("Review step overflow", false, "missing QA template/client");
    record("Create draft snapshots the pinned version", false, "missing QA template/client");
  } else {
    const v1 = template.versions[0].version;
    const reviewUrl = `${BASE}/contracts/new?templateId=${template.id}&templateVersion=${v1}&clientId=${client.id}&step=build`;

    await owner.goto(reviewUrl, { waitUntil: "networkidle0" });
    record("Mobile review step has no overflow", !(await hasOverflow(owner)));
    record(
      "Review shows pinned snapshot copy",
      (await textHas(owner, "Create draft")) && (await textHas(owner, "Not live template data")),
    );

    await owner.setViewport({ width: 768, height: 1024 });
    await owner.goto(reviewUrl, { waitUntil: "networkidle0" });
    record("Tablet review step has no overflow", !(await hasOverflow(owner)));

    await owner.setViewport({ width: 1280, height: 800 });
    await owner.goto(reviewUrl, { waitUntil: "networkidle0" });
    await owner.waitForSelector("#title");
    const title = `Builder QA ${Date.now()}`;
    await owner.type("#title", title);
    await owner.type("#value", "1500.00");
    await Promise.all([
      owner.waitForNavigation({ waitUntil: "networkidle0" }),
      owner.click("button[type=submit]"),
    ]);

    const created = await db.contract.findFirst({
      where: { title, deletedAt: null },
      include: { versions: { where: { version: 1 } } },
    });
    record(
      "Create draft snapshots the pinned version",
      owner.url().includes("/contracts/") &&
        created?.status === "DRAFT" &&
        created.versions[0]?.templateVersion === v1 &&
        Boolean(created.versions[0]?.body),
      created ? `${created.id} v${created.versions[0]?.templateVersion}` : owner.url(),
    );

    if (created) {
      await owner.goto(`${BASE}/contracts/${created.id}/edit`, { waitUntil: "networkidle0" });
      record(
        "Edit draft does not re-read the template",
        (await textHas(owner, `Generated from template v${v1}`)) &&
          (await textHas(owner, "does not re-read")),
      );
    } else {
      record("Edit draft does not re-read the template", false, "draft was not created");
    }
  }

  const viewer = await signIn(browser, "qa-viewer-a@vellum.test");
  await viewer.goto(`${BASE}/contracts/new`, { waitUntil: "networkidle0" });
  record("Viewer is denied the builder", await textHas(viewer, "You cannot create contracts"));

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
    return true;
  });
  record("No browser console errors", realConsole.length === 0, JSON.stringify(realConsole.slice(0, 5)));
  record(
    "No unexpected failed network requests",
    realNetwork.length === 0,
    JSON.stringify(realNetwork.slice(0, 5)),
  );

  await browser.close();
  await db.$disconnect();
  const failed = results.filter((item) => !item.ok);
  console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
  if (failed.length) process.exit(1);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
