import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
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
});
