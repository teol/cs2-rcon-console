import { svelte } from "@sveltejs/vite-plugin-svelte";
import { svelteTesting } from "@testing-library/svelte/vite";
import { defineConfig } from "vitest/config";
// Holds the version of the releases, which CI sets from the tag
import desktopPackage from "../desktop/package.json" with { type: "json" };

export default defineConfig({
  plugins: [svelte(), svelteTesting()],
  define: { __APP_VERSION__: JSON.stringify(desktopPackage.version) },
  build: {
    // The server's Content-Security-Policy does not allow data: URLs
    assetsInlineLimit: 0,
    // Bundled packages, fonts included, still have to be credited
    license: { fileName: "third-party-licenses.md" },
  },
  server: {
    proxy: {
      // Object form on purpose: the string shorthand rewrites the Host header,
      // which the server compares with the page origin.
      "/auth": {
        target: "http://localhost:3000",
      },
      "/ws": {
        target: "http://localhost:3000",
        ws: true,
      },
    },
  },
  test: {
    environment: "jsdom",
    include: ["src/**/*.test.ts"],
  },
});
