import { resolve } from "node:path";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

import type { Plugin } from "vite";

const repoRoot = resolve(import.meta.dirname, "../..");
const library = resolve(repoRoot, "packages/data-griddle/src");

// The grid creates its stores once and Fast Refresh keeps them, so a hot update would leave it
// running the old store code. Reload the page instead. A remount from an HMR event is not enough:
// it runs before React Refresh applies the new module. The built bundle doesn't show which source file
// changed, so in dist mode every rebuild reloads.
function reloadOnStoreEdit(): Plugin {
  return {
    name: "sandbox-reload-on-store-edit",
    apply: "serve",
    hotUpdate({ file }) {
      if (
        (file.includes("/packages/data-griddle/src/core/store/") &&
          !file.endsWith(".test.ts")) ||
        file.endsWith("/packages/data-griddle/dist/index.js")
      ) {
        this.environment.hot.send({ type: "full-reload" });
        return [];
      }
    },
  };
}

// Runs on the library source by default. SANDBOX_TARGET=dist resolves the built package instead,
// the way a consumer does.
export default defineConfig({
  root: import.meta.dirname,
  plugins: [react(), reloadOnStoreEdit()],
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
