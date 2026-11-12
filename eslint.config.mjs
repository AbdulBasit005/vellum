import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const adminImportPatterns = [
  {
    group: ["@/features/admin", "@/features/admin/*", "@/server/admin", "@/server/admin/*"],
    message: "Customer code must not import the admin surface.",
  },
];

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    "scripts/**",
  ]),
  {
    files: [
      "src/features/**/*.{ts,tsx}",
      "src/components/**/*.{ts,tsx}",
      "src/lib/**/*.{ts,tsx}",
      "src/app/**/*.{ts,tsx}",
      "src/server/**/*.{ts,tsx}",
    ],
    ignores: [
      "src/features/admin/**",
      "src/server/admin/**",
      "src/app/(admin)/**",
      "src/app/api/admin/**",
      "src/server/production-config.ts",
      "src/proxy.ts",
    ],
    rules: {
      "no-restricted-imports": ["error", { patterns: adminImportPatterns }],
    },
  },
]);

export default eslintConfig;
