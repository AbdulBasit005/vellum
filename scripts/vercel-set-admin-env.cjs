/**
 * Set platform-admin env on Vercel (preview + production).
 *
 * App host (customer):
 *   node scripts/vercel-set-admin-env.cjs --app https://vellum.nexelix.co
 *
 * Dedicated admin subdomain (recommended):
 *   node scripts/vercel-set-admin-env.cjs --admin-host admin.nexelix.co
 *
 * Requires: vercel CLI logged in, project linked.
 * Does not rotate existing secrets unless --rotate-secrets is passed.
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

function argValue(flag) {
  const index = process.argv.indexOf(flag);
  if (index === -1) return undefined;
  return process.argv[index + 1];
}

function hasFlag(flag) {
  return process.argv.includes(flag);
}

function add(name, value, environment) {
  execSync(
    `vercel env add ${name} ${environment} --yes --force --value ${JSON.stringify(value)}`,
    { stdio: ["ignore", "pipe", "pipe"], encoding: "utf8", shell: true },
  );
  console.log(`set ${name} (${environment})`);
}

function remove(name, environment) {
  try {
    execSync(`vercel env rm ${name} ${environment} --yes`, {
      stdio: ["ignore", "pipe", "pipe"],
      encoding: "utf8",
      shell: true,
    });
    console.log(`removed ${name} (${environment})`);
  } catch {
    // ignore missing
  }
}

const adminHostArg = argValue("--admin-host");
const appOriginArg = argValue("--app");
const rotateSecrets = hasFlag("--rotate-secrets");

let host;
let singleHost = false;

if (adminHostArg) {
  host = adminHostArg.trim().toLowerCase().replace(/^https?:\/\//, "").split("/")[0];
  singleHost = false;
} else {
  const origin = (appOriginArg || getEnv("APP_ORIGIN") || "").replace(/\/$/, "");
  if (!origin) {
    console.error(
      "usage:\n  node scripts/vercel-set-admin-env.cjs --admin-host admin.nexelix.co\n  node scripts/vercel-set-admin-env.cjs --app https://vellum.nexelix.co",
    );
    process.exit(1);
  }
  try {
    host = new URL(origin).host;
  } catch {
    console.error("Invalid --app origin URL");
    process.exit(1);
  }
  singleHost = true;
}

if (!host) {
  console.error("Admin host is required.");
  process.exit(1);
}

const pairs = [["ADMIN_HOST", host]];

if (singleHost) {
  pairs.push(["ADMIN_SINGLE_HOST", "true"]);
}

if (rotateSecrets) {
  pairs.push(
    ["ADMIN_SESSION_SECRET", crypto.randomBytes(32).toString("hex")],
    ["ADMIN_TOTP_ENCRYPTION_KEY", crypto.randomBytes(32).toString("hex")],
  );
} else {
  const sessionSecret = getEnv("ADMIN_SESSION_SECRET");
  const totpKey = getEnv("ADMIN_TOTP_ENCRYPTION_KEY");
  // Only set secrets when missing locally guidance — for subdomain switch we leave
  // existing Vercel secrets alone unless --rotate-secrets.
  if (sessionSecret) pairs.push(["ADMIN_SESSION_SECRET", sessionSecret]);
  if (totpKey) pairs.push(["ADMIN_TOTP_ENCRYPTION_KEY", totpKey]);
}

for (const environment of ["preview", "production"]) {
  if (!singleHost) {
    remove("ADMIN_SINGLE_HOST", environment);
  }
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

const adminUrl = `https://${host}/admin/sign-in`;
console.log("done — admin at", adminUrl);
if (!singleHost) {
  console.log("DNS: point", host, "CNAME → cname.vercel-dns.com (or A/ALIAS per Vercel domain UI).");
}
console.log("Create an operator locally against production DB:");
console.log("  npm.cmd run admin:create -- --email you@example.com");
