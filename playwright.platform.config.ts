import { defineConfig, devices } from "@playwright/test";
export default defineConfig({
  testDir: "./tests",
  testMatch: "platform.spec.ts",
  workers: 1,
  retries: 0,
  reporter: "list",
  outputDir: "test-results/platform",
  timeout: 360000,
  use: {
    baseURL: "http://localhost:3011",
    trace: "retain-on-failure",
    actionTimeout: 20000,
    navigationTimeout: 30000,
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: "npm.cmd run dev -- --port 3011",
    url: "http://localhost:3011",
    reuseExistingServer: false,
    timeout: 120000,
    env: {
      BACKEND_URL: "http://127.0.0.1:8011",
      NEXT_PUBLIC_WEBSOCKET_URL: "ws://127.0.0.1:8011/platform/ws",
    },
  },
});
