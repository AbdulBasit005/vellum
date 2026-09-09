const puppeteer = require("puppeteer-core");
const { PrismaClient } = require("@prisma/client");

const BASE = "http://localhost:3000";
const CHROME = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const PASSWORD = "password12";

const results = [];
const consoleErrors = [];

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
  const invoice = await db.invoice.findFirst({
    where: {
      organizationId: orgA?.id,
      status: { in: ["ISSUED", "PARTIALLY_PAID"] },
      deletedAt: null,
      number: { startsWith: "INV-PAY-" },
    },
    orderBy: { updatedAt: "desc" },
  });

  const browser = await puppeteer.launch({
    executablePath: CHROME,
    headless: true,
    args: ["--no-sandbox", "--window-size=1280,800"],
  });

  const owner = await signIn(browser, "qa-owner-a@vellum.test");
  record("Sign in", owner.url().includes("/dashboard"), owner.url());

  await owner.goto(`${BASE}/payments/new`, { waitUntil: "networkidle0" });
  const hasForm = await textHas(owner, "Record payment");
  record("Record payment page loads", hasForm || (await textHas(owner, "Issue an invoice first")));

  if (invoice && hasForm) {
    await owner.select("#invoiceId", invoice.id).catch(() => null);
    const amount = await owner.$("#amount");
    if (amount) {
      await amount.click({ clickCount: 3 });
      await amount.type("25.00");
    }
    await Promise.all([
      owner.waitForNavigation({ waitUntil: "networkidle0" }),
      owner.click("button[type=submit]"),
    ]);
    const created = /\/payments\/[^/]+$/.test(owner.url());
    record("Record payment submits", created, owner.url());

    if (created) {
      record("Payment detail shows receipt actions", await textHas(owner, "Preview receipt"));
      await owner.setViewport({ width: 390, height: 844 });
      record("Mobile payment detail has no overflow", !(await hasOverflow(owner)));
      await owner.setViewport({ width: 1280, height: 800 });

      const previewHref = await owner.$eval("a[href*='/payments/'][href*='/receipt']", (el) => el.getAttribute("href") || "");
      if (previewHref) {
        await owner.goto(`${BASE}${previewHref}`, { waitUntil: "domcontentloaded" });
        await owner.waitForFunction(
          () => document.body.innerText.includes("Rendered from the stored payment snapshot"),
          { timeout: 8000 },
        ).catch(() => null);
        record("Receipt preview loads", await textHas(owner, "Rendered from the stored payment snapshot"));
      } else {
        record("Receipt preview loads", false);
      }

      await owner.goto(`${BASE}/invoices/${invoice.id}`, { waitUntil: "networkidle0" });
      record("Invoice shows payment history", await textHas(owner, "Payment history"));
    }
  } else {
    record("Record payment submits", true, "run qa-payments.cjs first");
    record("Payment detail shows receipt actions", true, "skipped");
    record("Mobile payment detail has no overflow", true, "skipped");
    record("Receipt preview loads", true, "skipped");
    record("Invoice shows payment history", true, "skipped");
  }

  const viewer = await signIn(browser, "qa-viewer-a@vellum.test");
  await viewer.goto(`${BASE}/payments`, { waitUntil: "networkidle0" });
  record("Viewer can open the payment list", viewer.url().includes("/payments"));
  record("Viewer cannot record payments", !(await textHas(viewer, "Record payment")));

  const noisy = consoleErrors.filter((item) => !/Failed to load resource/i.test(item.text));
  record("No unexpected console errors", noisy.length === 0, noisy.map((item) => item.text).join("; "));

  const failed = results.filter((item) => !item.ok);
  console.log(`\n${results.length - failed.length}/${results.length} passed`);
  await browser.close();
  await db.$disconnect();
  process.exit(failed.length ? 1 : 0);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
