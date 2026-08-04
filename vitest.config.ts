import path from "path";
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    include: [
      "apps/web/src/**/*.test.ts",
      "services/api/src/**/*.test.ts",
      "packages/shared/src/**/*.test.ts",
    ],
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./apps/web/src"),
      "@languages-speak/shared": path.resolve(__dirname, "./packages/shared/src/index.ts"),
    },
  },
});
