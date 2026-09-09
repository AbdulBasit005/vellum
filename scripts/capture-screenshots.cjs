const fs = require("fs");
const path = require("path");
const puppeteer = require("puppeteer-core");

const BASE = "http://localhost:3000";
const CHROME = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const OUT = path.join(__dirname, "..", "screenshots");
const PASSWORD = "password12";
const EMAIL = "qa-owner-a@vellum.test";

const PUBLIC_PAGES = [
  ["01-home", "/"],
  ["02-features", "/features"],
  ["03-contract-templates", "/contract-templates"],
  ["04-how-it-works", "/how-it-works"],
  ["05-pricing", "/pricing"],
  ["06-resources", "/resources"],
  ["07-security", "/security"],
  ["08-about", "/about"],
  ["09-contact", "/contact"],
  ["10-privacy", "/privacy"],
  ["11-terms", "/terms"],
  ["12-sign-in", "/sign-in"],
  ["13-sign-up", "/sign-up"],
];

const APP_PAGES = [
  ["20-dashboard", "/dashboard"],
  ["21-clients", "/clients"],
  ["22-clients-new", "/clients/new"],
  ["23-contracts", "/contracts"],
  ["24-contracts-new", "/contracts/new"],
  ["25-templates", "/templates"],
  ["26-templates-library", "/templates?tab=library"],
  ["27-templates-new", "/templates/new"],
  ["28-invoices", "/invoices"],
  ["29-invoices-new", "/invoices/new"],
  ["30-payments", "/payments"],
  ["31-payments-new", "/payments/new"],
  ["32-activity", "/activity"],
  ["33-notifications", "/notifications"],
  ["34-settings", "/settings"],
  ["35-settings-team", "/settings/team"],
  ["36-settings-organization", "/settings/organization"],
  ["37-settings-branding", "/settings/branding"],
];

async function shot(page, name) {
  const file = path.join(OUT, `${name}.png`);
  await page.screenshot({ path: file, fullPage: true });
  console.log(`saved ${name}.png  ${page.url()}`);
}

async function goto(page, href) {
  await page.goto(`${BASE}${href}`, { waitUntil: "networkidle0", timeout: 60000 });
}

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await puppeteer.launch({
    executablePath: CHROME,
    headless: true,
    args: ["--no-sandbox", "--window-size=1440,900"],
  });
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 900 });

  for (const [name, href] of PUBLIC_PAGES) {
    await goto(page, href);
    await shot(page, name);
  }

  // First catalog template card, if present
  await goto(page, "/contract-templates");
  const templateHref = await page.evaluate(() => {
    const a = document.querySelector('a[href^="/contract-templates/"]');
    return a ? a.getAttribute("href") : null;
  });
  if (templateHref) {
    await goto(page, templateHref);
    await shot(page, "14-template-detail");
  }

  await goto(page, "/sign-in");
  await page.waitForSelector("#email");
  await page.type("#email", EMAIL);
  await page.type("#password", PASSWORD);
  await Promise.all([
    page.waitForNavigation({ waitUntil: "networkidle0", timeout: 60000 }).catch(() => null),
    page.click("button[type=submit]"),
  ]);
  await shot(page, "19-after-sign-in");

  for (const [name, href] of APP_PAGES) {
    await goto(page, href);
    await shot(page, name);
  }

  // First existing client / contract / invoice if lists have rows
  const detailLinks = [
    ["38-client-detail", "a[href^='/clients/']"],
    ["39-contract-detail", "a[href^='/contracts/']"],
    ["40-invoice-detail", "a[href^='/invoices/']"],
    ["41-template-workspace", "a[href^='/templates/']"],
  ];
  for (const [name, selector] of detailLinks) {
    const listHref =
      name.includes("client")
        ? "/clients"
        : name.includes("contract")
          ? "/contracts"
          : name.includes("invoice")
            ? "/invoices"
            : "/templates";
    await goto(page, listHref);
    const href = await page.evaluate((sel) => {
      const links = [...document.querySelectorAll(sel)].filter((a) => {
        const h = a.getAttribute("href") || "";
        return !h.endsWith("/new") && !h.includes("?") && h.split("/").filter(Boolean).length >= 2;
      });
      return links[0] ? links[0].getAttribute("href") : null;
    }, selector);
    if (href) {
      await goto(page, href);
      await shot(page, name);
    } else {
      console.log(`skip ${name} (no row)`);
    }
  }

  await page.setViewport({ width: 390, height: 844 });
  await goto(page, "/");
  await shot(page, "50-home-mobile");
  await goto(page, "/dashboard");
  await shot(page, "51-dashboard-mobile");
  await goto(page, "/pricing");
  await shot(page, "52-pricing-mobile");

  await browser.close();
  console.log(`done → ${OUT}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
