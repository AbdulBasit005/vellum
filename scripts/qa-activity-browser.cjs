const puppeteer = require("puppeteer-core");

const BASE = process.env.QA_BASE_URL || "http://localhost:3000";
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
  const browser = await puppeteer.launch({
    executablePath: CHROME,
    headless: true,
    args: ["--no-sandbox", "--window-size=1280,800"],
  });

  const owner = await signIn(browser, "qa-owner-a@vellum.test");
  record("Sign in", owner.url().includes("/dashboard"), owner.url());

  await owner.goto(`${BASE}/activity`, { waitUntil: "networkidle0" });
  record("Owner activity page loads", await textHas(owner, "Activity"));
  record("Owner sees filters", (await textHas(owner, "Actor")) && (await textHas(owner, "Action")));
  record("Owner cannot edit history", !(await textHas(owner, "Clear history")) && !(await textHas(owner, "Delete event")));

  await owner.setViewport({ width: 390, height: 844 });
  await owner.goto(`${BASE}/activity`, { waitUntil: "networkidle0" });
  record("Activity does not overflow at 390px", !(await hasOverflow(owner)));
  await owner.setViewport({ width: 1280, height: 800 });

  const viewer = await signIn(browser, "qa-viewer-a@vellum.test");
  await viewer.goto(`${BASE}/activity`, { waitUntil: "networkidle0" });
  record("Viewer can open activity", viewer.url().includes("/activity") && (await textHas(viewer, "Activity")));

  const member = await signIn(browser, "qa-member-a@vellum.test");
  await member.goto(`${BASE}/activity`, { waitUntil: "networkidle0" });
  record("Member is denied", await textHas(member, "You do not have permission to view activity"));
  const memberActivityLink = await member.$('a[href="/activity"]');
  record("Member nav hides Activity", memberActivityLink === null && member.url().includes("/activity"));

  const noisy = consoleErrors.filter((item) => !/Failed to load resource/i.test(item.text));
  record("No unexpected console errors", noisy.length === 0, noisy.map((item) => item.text).join("; "));

  const failed = results.filter((item) => !item.ok);
  console.log(`\n${results.length - failed.length}/${results.length} passed`);
  await browser.close();
  process.exit(failed.length ? 1 : 0);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
