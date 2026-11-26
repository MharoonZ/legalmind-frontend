import { defineConfig } from "@playwright/test";
import platform from "./playwright.platform.config";
export default defineConfig({
  ...platform,
  testMatch: "workflow-enhancements.spec.ts",
  timeout: 90000,
  outputDir: "test-results/workflow-enhancements",
});
