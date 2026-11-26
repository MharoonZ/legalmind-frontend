import { defineConfig, devices } from "@playwright/test";
export default defineConfig({
  testDir: "./tests",
  testMatch: "platform.spec.ts",
  workers: 1,
  retries: 0,
  reporter: "list",
  outputDir: "test-results/platform",
  timeout: 180000,
  use: { baseURL: "http://localhost:3011", trace: "retain-on-failure" },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: "npm.cmd run dev -- --port 3011",
    url: "http://localhost:3011",
    reuseExistingServer: false,
    timeout: 120000,
    env: { BACKEND_URL: "http://127.0.0.1:8011" },
  },
});
