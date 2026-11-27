import { defineConfig, devices } from "@playwright/test";

/**
 * Focused end-to-end journeys against the isolated test backend.
 * Start the backend first (from legalmind-backend):
 *   python -m uvicorn tests.platform_server:app --port 8011
 * It uses a temporary SQLite database and never touches real data or sends email.
 */
const npm = process.platform === "win32" ? "npm.cmd" : "npm";
export default defineConfig({
  testDir: "./tests",
  testMatch: "journeys.spec.ts",
  workers: 1,
  retries: 0,
  reporter: "list",
  outputDir: "test-results/journeys",
  timeout: 180000,
  use: {
    baseURL: "http://localhost:3011",
    trace: "off",
    actionTimeout: 15000,
    navigationTimeout: 30000,
    // Optional: point at an existing Chromium instead of the downloaded test browser.
    launchOptions: process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {},
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: `${npm} run dev -- --port 3011`,
    url: "http://localhost:3011",
    reuseExistingServer: true,
    timeout: 120000,
    env: {
      BACKEND_URL: "http://127.0.0.1:8011",
      NEXT_PUBLIC_WEBSOCKET_URL: "ws://127.0.0.1:8011/platform/ws",
    },
  },
});
