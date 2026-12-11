import { defineConfig, devices } from "@playwright/test";
const https = process.env.CLUB_TEST_HTTPS === "1";
const baseURL = `${https ? "https" : "http"}://${process.env.CLUB_TEST_HOST ?? "127.0.0.1"}:${process.env.CLUB_TEST_PORT ?? "8788"}`;
export default defineConfig({
  testDir: "./tests/browser",
  fullyParallel: false,
  workers: 1,
  ...(process.env.CLUB_MOBILE === "webkit" ? {
    projects: [{ name: "mobile-webkit", use: { ...devices["iPhone 13"], browserName: "webkit" } }],
  } : process.env.CLUB_MOBILE === "chromium" ? {
    projects: [{ name: "mobile-chromium", use: { ...devices["Pixel 7"], browserName: "chromium" } }],
  } : {}),
  timeout: 60000,
  retries: 0,
  use: {
    baseURL,
    ignoreHTTPSErrors: https,
    browserName: "chromium",
    trace: "retain-on-failure",
  },
  outputDir: ".local/playwright-results",
  reporter: [["list"]],
  webServer: {
    command: "node scripts/e2e-server.mjs",
    url: baseURL,
    ignoreHTTPSErrors: https,
    reuseExistingServer: false,
    timeout: 120000,
  },
});
