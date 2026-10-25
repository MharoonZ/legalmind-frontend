import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./tests", testMatch: "**/*.live.spec.ts", workers: 1, retries: 0,
  timeout: 300_000, reporter: "list", outputDir: "test-results/live",
  use: { baseURL: "http://localhost:3000", trace: "off", screenshot: "off" },
  projects: [{ name: "chromium-live", use: { ...devices["Desktop Chrome"] } }],
  webServer: { command: "npm.cmd run dev", url: "http://localhost:3000", reuseExistingServer: true, timeout: 120_000 },
});
