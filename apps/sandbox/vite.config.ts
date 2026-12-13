import { resolve } from "node:path";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

import type { Plugin } from "vite";

const repoRoot = resolve(import.meta.dirname, "../..");
const library = resolve(repoRoot, "packages/data-griddle/src");

// The grid creates its stores once and Fast Refresh keeps them, so an edit to a store needs a
// remount to take effect. The normal hot update still happens.
function storeRemount(): Plugin {
  return {
    name: "sandbox-store-remount",
    apply: "serve",
    hotUpdate({ file }) {
      if (
        file.includes("/packages/data-griddle/src/core/store/") &&
        !file.endsWith(".test.ts")
      ) {
        this.environment.hot.send({ type: "custom", event: "sandbox:remount" });
      }
    },
  };
}

// Runs on the library source by default. SANDBOX_TARGET=dist resolves the built package instead,
// the way a consumer does.
export default defineConfig({
  root: import.meta.dirname,
  plugins: [react(), storeRemount()],
  resolve: {
    alias: [
      { find: /^@\//, replacement: `${resolve(repoRoot, "apps/docs")}/` },
      ...(process.env.SANDBOX_TARGET === "dist"
        ? []
        : [
            {
              find: /^data-griddle$/,
              replacement: resolve(library, "index.ts"),
            },
            {
              find: /^data-griddle\/styles\.css$/,
              replacement: resolve(
                import.meta.dirname,
                "src/source-styles.css"
              ),
            },
          ]),
    ],
  },
  server: { fs: { allow: [repoRoot] } },
});
