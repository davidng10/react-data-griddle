import js from "@eslint/js";
import reactHooks from "eslint-plugin-react-hooks";
import { defineConfig, globalIgnores } from "eslint/config";
import globals from "globals";
import tseslint from "typescript-eslint";

// Docs examples are shown for readers to copy, so they may only use what a reader has. `outside` is
// the relative prefix that leaves apps/docs/examples/ from the files it is applied to.
const exampleImports = (outside) => ({
  "no-restricted-imports": [
    "error",
    {
      patterns: [
        {
          regex: `^(?!(react|data-griddle|data-griddle/styles\\.css)$|\\.{1,2}/)|^(\\./)*${outside}`,
          message:
            "Docs examples may import only react, data-griddle, and files in apps/docs/examples/.",
        },
      ],
    },
  ],
});

export default defineConfig([
  globalIgnores([
    "**/dist/**",
    "coverage",
    "**/.next/**",
    "**/out/**",
    "**/next-env.d.ts",
    "plan/**",
  ]),
  {
    files: ["**/*.{ts,tsx}"],
    extends: [
      js.configs.recommended,
      tseslint.configs.recommended,
      reactHooks.configs.flat.recommended,
    ],
    languageOptions: {
      globals: globals.browser,
    },
    rules: {
      "@typescript-eslint/no-unused-vars": "error",
    },
  },
  {
    files: ["apps/docs/examples/*.{ts,tsx}"],
    rules: exampleImports("\\.\\./"),
  },
  {
    files: ["apps/docs/examples/*/**/*.{ts,tsx}"],
    rules: exampleImports("\\.\\./\\.\\./"),
  },
]);
