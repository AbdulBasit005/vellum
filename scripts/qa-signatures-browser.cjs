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
    where: {
      organizationId: orgA?.id,
      status: "ACTIVE",
      deletedAt: null,
      title: { startsWith: "Signature QA" },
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

  if (!contract) {
    record("Org signed PDF", false, "no Signature QA contract — run qa-signatures.cjs first");
  } else {
    await owner.setViewport({ width: 390, height: 844 });
    await owner.goto(`${BASE}/contracts/${contract.id}`, { waitUntil: "networkidle0" });
    record("Mobile contract page has no overflow", !(await hasOverflow(owner)));
    record("Organization sees the signed record", await textHas(owner, "Download signed PDF"));

    await owner.setViewport({ width: 1280, height: 800 });
    await owner.goto(`${BASE}/contracts/${contract.id}?tab=portal`, { waitUntil: "networkidle0" });
    record("Portal tab shows a completed invitation", await textHas(owner, "completed"));
  }

  const guestContext = await browser.createBrowserContext();
  const guest = await guestContext.newPage();
  await attachLogging(guest, "guest");
  await guest.setViewport({ width: 390, height: 844 });

  if (contract) {
    await owner.goto(`${BASE}/contracts/${contract.id}?tab=portal`, { waitUntil: "networkidle0" });
    await owner.waitForSelector("#portal-invite-form #signerEmail");
    await owner.click("#signerEmail", { clickCount: 3 });
    await owner.type("#signerEmail", `sign-qa-${Date.now()}@vellum.test`);
    await Promise.all([
      owner.waitForFunction(() => document.body.innerText.includes("Invitation created")),
      owner.click("#portal-invite-form button[type=submit]"),
    ]);
    const portalUrl = await owner.evaluate(() => {
      const text = document.body.innerText;
      const match = text.match(/https?:\/\/\S+\/review\/[A-Za-z0-9_-]+/);
      return match ? match[0] : "";
    });
    record("New invitation link is shown once", Boolean(portalUrl), portalUrl);

    if (portalUrl) {
      await guest.goto(portalUrl, { waitUntil: "networkidle0" });
      record("Mobile review has no overflow", !(await hasOverflow(guest)));
      record("Client sees the issued snapshot", await textHas(guest, "issued contract snapshot"));
      await Promise.all([
        guest.waitForNavigation({ waitUntil: "networkidle0" }).catch(() => null),
        guest.click("#portal-accept-form button[type=submit]"),
      ]);
      await guest.waitForFunction(() => document.body.innerText.includes("Continue to signing"), { timeout: 8000 }).catch(() => null);
      await guest.click("a[href*='/sign']");
      await guest.waitForSelector("#portal-sign-form", { timeout: 8000 });
      record("Mobile sign page has no overflow", !(await hasOverflow(guest)));
      const signerName = await guest.$eval("body", (el) => {
        const match = el.innerText.match(/Type (.+) to confirm/);
        return match ? match[1].trim() : "QA Client A";
      });
      await guest.type("#typedName", signerName);
      await guest.click("#consent");
      await Promise.all([
        guest.waitForFunction(() => document.body.innerText.includes("already signed") || document.body.innerText.includes("Signature evidence"), {
          timeout: 15000,
        }).catch(() => null),
        guest.click("#portal-sign-form button[type=submit]"),
      ]);
      await guest.goto(portalUrl, { waitUntil: "networkidle0" });
      record("Client signed the issued snapshot", await textHas(guest, "Signature evidence"));
      record("Client does not see organization chrome", !(await textHas(guest, "Dashboard")));
    }
  }

  const realConsole = consoleErrors.filter((item) => {
    const text = item.text;
    if (text.includes("favicon")) return false;
    if (text.includes("net::ERR_ABORTED")) return false;
    return true;
  });
  const realNetwork = networkErrors.filter((item) => {
    const error = String(item.error || "");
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
