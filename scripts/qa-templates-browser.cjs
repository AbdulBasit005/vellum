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
    select: { id: true, name: true },
  });
  const templateB = await db.template.findFirst({
    where: { name: "QA Template Bravo Secret", deletedAt: null },
    select: { id: true },
  });

  const browser = await puppeteer.launch({
    executablePath: CHROME,
    headless: true,
    args: ["--no-sandbox", "--window-size=1280,800"],
  });

  const owner = await signIn(browser, "qa-owner-a@vellum.test");
  record("1. Sign in lands on dashboard", owner.url().includes("/dashboard"), owner.url());
  await owner.reload({ waitUntil: "networkidle0" });
  record("1. Refresh keeps the session", owner.url().includes("/dashboard"), owner.url());

  await Promise.all([
    owner.waitForNavigation({ waitUntil: "networkidle0" }),
    owner.click("a[href='/templates']"),
  ]);
  record("Templates list opens", owner.url().includes("/templates") && (await textHas(owner, "template")), owner.url());

  await owner.goto(`${BASE}/templates?q=zzzz-nomatch`, { waitUntil: "networkidle0" });
  record("Empty search state", await textHas(owner, "No matching templates"));

  await owner.goto(`${BASE}/templates/new`, { waitUntil: "networkidle0" });
  record("Create page loads", await textHas(owner, "Create template"));
  const nameValid = await owner.$eval("#name", (el) => {
    el.value = "";
    return el.checkValidity();
  });
  record("Empty required name fails browser validation", nameValid === false);

  if (template) {
    await owner.goto(`${BASE}/templates/${template.id}`, { waitUntil: "networkidle0" });
    record("Detail opens", await textHas(owner, template.name), owner.url());

    const tabs = [
      ["overview", "Category"],
      ["body", template.name],
      ["variables", "Built-in variables"],
      ["clauses", "clause"],
      ["versions", "Version"],
      ["activity", "Template created"],
    ];
    for (const [tab, expected] of tabs) {
      await owner.goto(`${BASE}/templates/${template.id}?tab=${tab}`, { waitUntil: "networkidle0" });
      record(`${tab} tab visible`, await textHas(owner, expected), owner.url());
    }

    await owner.goto(`${BASE}/contracts/new?templateId=${template.id}`, { waitUntil: "networkidle0" });
    record(
      "Create contract from template",
      (await textHas(owner, "Later template edits")) && (await textHas(owner, "snapshots a published template version")),
    );

    await owner.setViewport({ width: 390, height: 844 });
    await owner.goto(`${BASE}/templates`, { waitUntil: "networkidle0" });
    record("11. Templates list does not overflow at 390px", !(await hasOverflow(owner)));
    await owner.goto(`${BASE}/templates/${template.id}`, { waitUntil: "networkidle0" });
    record("11. Template details do not overflow at 390px", !(await hasOverflow(owner)));
    await owner.goto(`${BASE}/templates/new`, { waitUntil: "networkidle0" });
    record("11. Create editor does not overflow at 390px", !(await hasOverflow(owner)));
    await owner.goto(`${BASE}/templates/${template.id}/edit`, { waitUntil: "networkidle0" });
    record("11. Draft editor does not overflow at 390px", !(await hasOverflow(owner)));

    await owner.setViewport({ width: 768, height: 1024 });
    await owner.goto(`${BASE}/templates`, { waitUntil: "networkidle0" });
    record("11. Templates list does not overflow at 768px", !(await hasOverflow(owner)));
    await owner.goto(`${BASE}/templates/${template.id}`, { waitUntil: "networkidle0" });
    record("11. Template details do not overflow at 768px", !(await hasOverflow(owner)));
    await owner.goto(`${BASE}/templates/new`, { waitUntil: "networkidle0" });
    record("11. Create editor does not overflow at 768px", !(await hasOverflow(owner)));

    await owner.setViewport({ width: 1280, height: 800 });
    await owner.goto(`${BASE}/templates/${template.id}`, { waitUntil: "networkidle0" });
    record("11. Template details do not overflow on desktop", !(await hasOverflow(owner)));
  }

  if (templateB) {
    await owner.goto(`${BASE}/templates/${templateB.id}`, { waitUntil: "networkidle0" });
    const leaked = (await textHas(owner, "QA Template Bravo Secret")) || (await textHas(owner, "SECRET_TEMPLATE_BODY"));
    record("Cross-org URL is not found", (await textHas(owner, "Template not found")) && !leaked);
  }

  const viewer = await signIn(browser, "qa-viewer-a@vellum.test");
  await viewer.goto(`${BASE}/templates`, { waitUntil: "networkidle0" });
  record("Viewer list is read-only", !(await textHas(viewer, "Create template")) && (await textHas(viewer, "template")));
  if (template) {
    await viewer.goto(`${BASE}/templates/${template.id}/edit`, { waitUntil: "networkidle0" });
    record("Viewer edit route is denied", await textHas(viewer, "You cannot edit templates"));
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
    if (error === "HTTP 404" && url.includes("/templates/")) return false;
    return true;
  });
  record("No browser console errors", realConsole.length === 0, JSON.stringify(realConsole.slice(0, 5)));
  record(
    "No unexpected failed network requests",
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
