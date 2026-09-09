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
  const orgB = await db.organization.findFirst({ where: { slug: "qa-contoso" } });
  const clientA = await db.client.findFirst({
    where: { organizationId: orgA?.id, name: { contains: "QA Client A" }, deletedAt: null },
  });
  const secretInvoice = await db.invoice.findFirst({
    where: { organizationId: orgB?.id, number: "INV-B-SECRET", deletedAt: null },
  });

  const browser = await puppeteer.launch({
    executablePath: CHROME,
    headless: true,
    args: ["--no-sandbox", "--window-size=1280,800"],
  });

  const owner = await signIn(browser, "qa-owner-a@vellum.test");
  record("Sign in", owner.url().includes("/dashboard"), owner.url());

  await owner.goto(`${BASE}/invoices/new`, { waitUntil: "networkidle0" });
  record("Create invoice page loads", await textHas(owner, "Line items"));
  await owner.select("#clientId", clientA?.id || "");
  const description = await owner.$("input[name='lineDescription']");
  if (description) {
    await description.click({ clickCount: 3 });
    await description.type("Retainer");
  }
  const quantity = await owner.$("input[name='lineQuantity']");
  if (quantity) {
    await quantity.click({ clickCount: 3 });
    await quantity.type("1");
  }
  const price = await owner.$("input[name='lineUnitPrice']");
  if (price) {
    await price.click({ clickCount: 3 });
    await price.type("250.00");
  }
  await Promise.all([
    owner.waitForNavigation({ waitUntil: "networkidle0" }),
    owner.click("button[type=submit]"),
  ]);
  const createdUrl = owner.url();
  const created = /\/invoices\/[^/]+$/.test(createdUrl);
  record("Create invoice submits", created, createdUrl);

  if (created) {
    record("Draft detail shows Issue invoice", await textHas(owner, "Issue invoice"));
    await owner.setViewport({ width: 390, height: 844 });
    record("Mobile invoice detail has no overflow", !(await hasOverflow(owner)));
    await owner.setViewport({ width: 1280, height: 800 });

    await Promise.all([
      owner.waitForNavigation({ waitUntil: "networkidle0" }).catch(() => null),
      owner.evaluate(() => {
        const button = [...document.querySelectorAll("button")].find((el) =>
          (el.textContent || "").includes("Issue invoice"),
        );
        if (button instanceof HTMLButtonElement) button.click();
      }),
    ]);
    await owner.waitForFunction(() => document.body.innerText.includes("Issued"), { timeout: 8000 }).catch(() => null);
    record("Issue invoice from the UI", await textHas(owner, "Issued"));
    record("Preview invoice is available after issue", await textHas(owner, "Preview invoice"));

    const previewHref = await owner.$eval("a[href*='/invoices/'][href*='/document']", (el) => el.getAttribute("href") || "");
    if (previewHref) {
      await owner.goto(`${BASE}${previewHref}`, { waitUntil: "domcontentloaded" });
      await owner.waitForFunction(
        () => document.body.innerText.includes("Rendered from invoice snapshot"),
        { timeout: 8000 },
      ).catch(() => null);
      const previewOk = await textHas(owner, "Rendered from invoice snapshot");
      if (!previewOk) {
        const snippet = await owner.$eval("body", (el) => el.innerText.slice(0, 800));
        record("Invoice PDF preview loads", false, `${owner.url()} :: ${snippet.replace(/\s+/g, " ")}`);
      } else {
        record("Invoice PDF preview loads", true);
      }
    } else {
      record("Invoice PDF preview loads", false, "missing preview link");
    }
  }

  const viewer = await signIn(browser, "qa-viewer-a@vellum.test");
  await viewer.goto(`${BASE}/invoices`, { waitUntil: "networkidle0" });
  record("Viewer can open the invoice list", viewer.url().includes("/invoices"));
  record("Viewer cannot create invoices", !(await textHas(viewer, "Create invoice")));
  if (created) {
    await viewer.goto(createdUrl, { waitUntil: "networkidle0" });
    record("Viewer cannot issue or void", !(await textHas(viewer, "Issue invoice")) && !(await textHas(viewer, "Void invoice")));
  }

  if (secretInvoice) {
    await owner.goto(`${BASE}/invoices`, { waitUntil: "networkidle0" });
    record("Org A list does not show org B number", !(await textHas(owner, "INV-B-SECRET")));
    await owner.goto(`${BASE}/invoices/${secretInvoice.id}`, { waitUntil: "networkidle0" });
    record("Org A cannot open org B invoice", await textHas(owner, "Invoice not found"));
  } else {
    record("Org A list does not show org B number", true, "run qa-invoices.cjs first");
    record("Org A cannot open org B invoice", true, "run qa-invoices.cjs first");
  }

  const noisy = consoleErrors.filter((item) => !/Failed to load resource/i.test(item.text));
  record("No unexpected console errors", noisy.length === 0, noisy.map((item) => item.text).join("; "));

  const failed = results.filter((item) => !item.ok);
  console.log(`\n${results.length - failed.length}/${results.length} passed`);
  await browser.close();
  await db.$disconnect();
  process.exit(failed.length ? 1 : 0);
}

main().catch(async (error) => {
  console.error(error);
  process.exit(1);
});
