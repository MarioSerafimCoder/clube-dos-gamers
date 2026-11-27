import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "./tests/browser",
  fullyParallel: false,
  workers: 1,
  timeout: 60000,
  retries: 0,
  use: {
    baseURL: "http://127.0.0.1:8788",
    browserName: "chromium",
    trace: "retain-on-failure",
  },
  outputDir: ".local/playwright-results",
  reporter: [["list"]],
  webServer: {
    command: "node scripts/e2e-server.mjs",
    url: "http://127.0.0.1:8788",
    reuseExistingServer: false,
    timeout: 120000,
  },
});
