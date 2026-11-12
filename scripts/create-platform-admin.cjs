/**
 * Thin wrapper so the owner can run:
 *   node scripts/create-platform-admin.cjs --email you@example.com
 * Prefer: npm run admin:create -- --email you@example.com
 */
const { spawnSync } = require("node:child_process");
const path = require("node:path");

const args = process.argv.slice(2);
const result = spawnSync(
  process.execPath,
  [
    "--import",
    "tsx",
    path.join(__dirname, "..", "src", "server", "admin", "cli-create-admin.ts"),
    ...args,
  ],
  { stdio: "inherit", shell: false },
);

process.exit(result.status ?? 1);
