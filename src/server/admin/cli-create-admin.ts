/**
 * Owner-only CLI: create a PlatformAdmin with TOTP + recovery codes.
 *
 *   npm run admin:create -- --email you@example.com
 *
 * Password is read from ADMIN_BOOTSTRAP_PASSWORD or prompted via stdin.
 * Prints TOTP URI / secret and recovery codes once — store them offline.
 */
import { createInterface } from "node:readline/promises";
import { stdin as input, stdout as output } from "node:process";
import { PrismaClient } from "@prisma/client";
import { provisionPlatformAdmin } from "@/server/admin/provision";

function argValue(flag: string): string | undefined {
  const index = process.argv.indexOf(flag);
  if (index === -1) return undefined;
  return process.argv[index + 1];
}

async function readPassword(): Promise<string> {
  const fromEnv = process.env.ADMIN_BOOTSTRAP_PASSWORD?.trim();
  if (fromEnv) return fromEnv;

  if (!process.stdin.isTTY) {
    throw new Error("Set ADMIN_BOOTSTRAP_PASSWORD when stdin is not a TTY.");
  }

  const rl = createInterface({ input, output });
  try {
    // readline does not hide input; prefer env in production bootstrap.
    const password = await rl.question("Password (≥12 chars): ");
    return password.trim();
  } finally {
    rl.close();
  }
}

async function main() {
  const email = argValue("--email")?.trim();
  if (!email) {
    console.error("Usage: npm run admin:create -- --email you@example.com");
    process.exitCode = 1;
    return;
  }

  const password = await readPassword();
  const db = new PrismaClient();
  try {
    const result = await provisionPlatformAdmin(db, { email, password });
    console.log("");
    console.log("Platform admin created.");
    console.log(`  id:    ${result.adminId}`);
    console.log(`  email: ${result.email}`);
    console.log("");
    console.log("Add this TOTP secret to your authenticator app (shown once):");
    console.log(`  secret: ${result.totpSecretBase32}`);
    console.log(`  uri:    ${result.totpUri}`);
    console.log("");
    console.log("Recovery codes (store offline; each works once):");
    for (const code of result.recoveryCodes) {
      console.log(`  ${code}`);
    }
    console.log("");
  } finally {
    await db.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
