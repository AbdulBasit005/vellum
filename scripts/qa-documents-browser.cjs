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
  const orgA = await db.organization.findFirst({ where: { slug: "qa-northwind" } });
  const contract = await db.contract.findFirst({
    where: { organizationId: orgA?.id, title: { startsWith: "PDF QA" }, deletedAt: null },
    orderBy: { createdAt: "desc" },
  });

  const browser = await puppeteer.launch({
    executablePath: CHROME,
    headless: true,
    args: ["--no-sandbox", "--window-size=1280,800"],
  });

  const owner = await signIn(browser, "qa-owner-a@vellum.test");
  record("Sign in", owner.url().includes("/dashboard"), owner.url());

  if (!contract) {
    record("Document preview", false, "missing PDF QA contract");
  } else {
    await owner.setViewport({ width: 390, height: 844 });
    await owner.goto(`${BASE}/contracts/${contract.id}`, { waitUntil: "networkidle0" });
    record("Mobile contract page has no overflow", !(await hasOverflow(owner)));
    record("Contract page offers document actions", await textHas(owner, "Preview document"));

    await owner.goto(`${BASE}/contracts/${contract.id}/document`, { waitUntil: "networkidle0" });
    record("Mobile document preview has no overflow", !(await hasOverflow(owner)));
    record("Preview names the stored snapshot", await textHas(owner, "stored snapshot"));

    await owner.setViewport({ width: 768, height: 1024 });
    await owner.goto(`${BASE}/contracts/${contract.id}/document`, { waitUntil: "networkidle0" });
    record("Tablet document preview has no overflow", !(await hasOverflow(owner)));

    await owner.setViewport({ width: 1280, height: 800 });
    await owner.goto(`${BASE}/contracts/${contract.id}/document`, { waitUntil: "networkidle0" });
    const iframe = await owner.$("iframe[title$='PDF preview']");
    record("Desktop preview mounts a PDF iframe", Boolean(iframe));
  }

  const viewer = await signIn(browser, "qa-viewer-a@vellum.test");
  if (contract) {
    await viewer.goto(`${BASE}/contracts/${contract.id}/document`, { waitUntil: "networkidle0" });
    record("Viewer can open the document preview", await textHas(viewer, "Download PDF"));
  } else {
    record("Viewer can open the document preview", false, "missing PDF QA contract");
  }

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
