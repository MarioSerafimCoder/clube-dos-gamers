import { defineConfig, devices } from "@playwright/test";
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
    baseURL: `http://127.0.0.1:${process.env.CLUB_TEST_PORT ?? "8788"}`,
    browserName: "chromium",
    trace: "retain-on-failure",
  },
  outputDir: ".local/playwright-results",
  reporter: [["list"]],
  webServer: {
    command: "node scripts/e2e-server.mjs",
    url: `http://127.0.0.1:${process.env.CLUB_TEST_PORT ?? "8788"}`,
    reuseExistingServer: false,
    timeout: 120000,
  },
});
