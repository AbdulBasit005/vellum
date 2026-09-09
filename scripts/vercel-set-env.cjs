const { execSync } = require("node:child_process");
const crypto = require("node:crypto");
const fs = require("node:fs");

function getEnv(key) {
  const text = fs.readFileSync(".env", "utf8");
  const m = text.match(new RegExp(`^${key}=(.*)$`, "m"));
  if (!m) return null;
  return m[1].trim().replace(/^["']|["']$/g, "");
}

function add(name, value, environment) {
  // Avoid printing secrets: do not log the value.
  execSync(
    `vercel env add ${name} ${environment} --scope nexelix --yes --force --value ${JSON.stringify(value)}`,
    { stdio: ["ignore", "pipe", "pipe"], encoding: "utf8", shell: true },
  );
  console.log(`set ${name} (${environment})`);
}

const origin = process.argv[2];
if (!origin) {
  console.error("usage: node scripts/vercel-set-env.cjs https://your-app.vercel.app");
  process.exit(1);
}

const databaseUrl = getEnv("DATABASE_URL");
const directUrl = getEnv("DIRECT_URL");
if (!databaseUrl || !directUrl) {
  console.error("DATABASE_URL / DIRECT_URL missing from .env");
  process.exit(1);
}

const authSecret = crypto.randomBytes(32).toString("hex");
const cronSecret = crypto.randomBytes(24).toString("hex");

const pairs = [
  ["DATABASE_URL", databaseUrl],
  ["DIRECT_URL", directUrl],
  ["AUTH_SECRET", authSecret],
  ["AUTH_URL", origin],
  ["APP_ORIGIN", origin],
  ["EMAIL_PROVIDER", "resend"],
  ["RESEND_API_KEY", process.env.RESEND_API_KEY?.trim() || "re_replace_me"],
  ["EMAIL_FROM", "Vellum <noreply@vellum.app>"],
  ["NOTIFICATIONS_CRON_SECRET", cronSecret],
];

for (const environment of ["preview", "production"]) {
  for (const [name, value] of pairs) {
    try {
      add(name, value, environment);
    } catch (error) {
      const message = String(error.stderr || error.message || error)
        .replace(/postgresql:\/\/[^\s"]+/g, "postgresql://***")
        .slice(0, 400);
      console.error(`failed ${name} (${environment}): ${message}`);
      process.exitCode = 1;
    }
  }
}

console.log("done");
