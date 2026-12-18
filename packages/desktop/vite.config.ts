import { defineConfig } from "vite";

/**
 * Bundles the main process with the server and all their dependencies, so that
 * the packaged app does not need a `node_modules` directory.
 */
export default defineConfig({
  build: {
    ssr: "src/main.ts",
    target: "node24",
    sourcemap: true,
    // Bundled packages still have to be credited
    license: { fileName: "third-party-licenses.md" },
    rolldownOptions: { external: ["electron"] },
  },
  ssr: { noExternal: true },
});
