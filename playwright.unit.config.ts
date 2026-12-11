import { defineConfig } from "@playwright/test";

// Pure unit tests: no browser and no web server.
export default defineConfig({
  testDir: "./tests/unit",
  testMatch: "**/*.unit.ts",
  reporter: "list",
  outputDir: "test-results/unit",
});
