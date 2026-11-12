import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const root = path.resolve(__dirname, "../..");

const allowedPrefixes = [
  path.join(root, "features", "admin"),
  path.join(root, "server", "admin"),
  path.join(root, "app", "(admin)"),
  path.join(root, "app", "api", "admin"),
  path.join(root, "server", "production-config.ts"),
  path.join(root, "proxy.ts"),
];

const importPattern =
  /from\s+["'](@\/(?:features|server)\/admin(?:\/[^"']*)?)["']|import\s*\(\s*["'](@\/(?:features|server)\/admin(?:\/[^"']*)?)["']\s*\)/g;

function walk(dir: string, files: string[] = []) {
  for (const entry of readdirSync(dir)) {
    if (entry === "node_modules" || entry === ".next" || entry === "admin") {
      // still recurse into sibling trees; skip only when path is under allowed later
    }
    const full = path.join(dir, entry);
    const stat = statSync(full);
    if (stat.isDirectory()) {
      if (entry === "node_modules" || entry === ".next") continue;
      walk(full, files);
    } else if (/\.(ts|tsx|mjs|js)$/.test(entry) && !entry.endsWith(".test.ts")) {
      files.push(full);
    }
  }
  return files;
}

function isAllowed(file: string) {
  const normalized = path.normalize(file);
  return allowedPrefixes.some(
    (prefix) => normalized === path.normalize(prefix) || normalized.startsWith(`${path.normalize(prefix)}${path.sep}`),
  );
}

describe("admin import boundary", () => {
  it("keeps customer code free of admin surface imports", () => {
    const files = walk(root);
    const violations: string[] = [];

    for (const file of files) {
      if (isAllowed(file)) continue;
      const source = readFileSync(file, "utf8");
      const matches = [...source.matchAll(importPattern)];
      for (const match of matches) {
        violations.push(`${path.relative(root, file)} → ${match[1] ?? match[2]}`);
      }
    }

    expect(violations).toEqual([]);
  });
});
