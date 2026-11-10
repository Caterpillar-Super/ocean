import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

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
    // Standalone DeepSeek Harness plugin project (own package.json/toolchain,
    // its client bundle uses the DSH ModuleLoader factory format, so Next.js's
    // app rules do not apply here).
    "plugins/**",
  ]),
]);

export default eslintConfig;
