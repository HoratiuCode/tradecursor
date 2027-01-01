import path from "node:path";
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    include: [
      "packages/core/src/**/*.test.ts",
      "apps/cli/src/**/*.test.ts",
      "apps/web/src/**/*.test.ts",
    ],
  },
  resolve: {
    alias: {
      "@tradecursor/core": path.resolve(import.meta.dirname, "./packages/core/src/index.ts"),
    },
  },
});
