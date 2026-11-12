/**
 * Set platform-admin env on Vercel (preview + production).
 * Usage:
 *   node scripts/vercel-set-admin-env.cjs https://your-app.vercel.app
 *
 * Requires: vercel CLI logged in (`vercel login`), project linked.
 */
const { execSync } = require("node:child_process");
const crypto = require("node:crypto");
const fs = require("node:fs");

function getEnv(key) {
  try {
    const text = fs.readFileSync(".env", "utf8");
    const m = text.match(new RegExp(`^${key}=(.*)$`, "m"));
    if (!m) return null;
    return m[1].trim().replace(/^["']|["']$/g, "");
  } catch {
    return null;
  }
}

function add(name, value, environment) {
  execSync(
    `vercel env add ${name} ${environment} --yes --force --value ${JSON.stringify(value)}`,
    { stdio: ["ignore", "pipe", "pipe"], encoding: "utf8", shell: true },
  );
  console.log(`set ${name} (${environment})`);
}

const originArg = process.argv[2];
const origin = (originArg || getEnv("APP_ORIGIN") || "").replace(/\/$/, "");
if (!origin) {
  console.error("usage: node scripts/vercel-set-admin-env.cjs https://your-app.vercel.app");
  process.exit(1);
}

let host;
try {
  host = new URL(origin).host;
} catch {
  console.error("Invalid origin URL");
  process.exit(1);
}

const sessionSecret =
  getEnv("ADMIN_SESSION_SECRET") || crypto.randomBytes(32).toString("hex");
const totpKey =
  getEnv("ADMIN_TOTP_ENCRYPTION_KEY") || crypto.randomBytes(32).toString("hex");

const pairs = [
  ["ADMIN_HOST", host],
  ["ADMIN_SINGLE_HOST", "true"],
  ["ADMIN_SESSION_SECRET", sessionSecret],
  ["ADMIN_TOTP_ENCRYPTION_KEY", totpKey],
];

for (const environment of ["preview", "production"]) {
  for (const [name, value] of pairs) {
    try {
      add(name, value, environment);
    } catch (error) {
      const message = String(error.stderr || error.message || error).slice(0, 400);
      console.error(`failed ${name} (${environment}): ${message}`);
      process.exitCode = 1;
    }
  }
}

console.log("done — admin at", `${origin}/admin/sign-in`);
console.log("Create an operator locally against production DB:");
console.log("  npm.cmd run admin:create -- --email you@example.com");
