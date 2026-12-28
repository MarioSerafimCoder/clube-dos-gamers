import { defineConfig, devices } from "@playwright/test";
const diagnostic = process.env.CLUB_TEST_DIAGNOSTICS === "1";
const instrumented = ["**/image-optimization.spec.ts", "**/smart-prefetch.spec.ts"];
const https = process.env.CLUB_TEST_HTTPS === "1";
const mobileFocus = process.env.CLUB_MOBILE === "ambos";
const baseURL = `${https ? "https" : "http"}://${process.env.CLUB_TEST_HOST ?? "127.0.0.1"}:${process.env.CLUB_TEST_PORT ?? "8788"}`;
export default defineConfig({
  testDir: "./tests/browser",
  ...(diagnostic ? { testMatch: instrumented } : { testIgnore: instrumented }),
  fullyParallel: false,
  workers: 1,
  ...(mobileFocus ? {
    projects: [
      { name: "mobile-chromium", use: { ...devices["Pixel 7"], browserName: "chromium" } },
      { name: "mobile-webkit", use: { ...devices["iPhone 13"], browserName: "webkit" } },
    ],
  } : process.env.CLUB_MOBILE === "webkit" ? {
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
    command: diagnostic
      ? "node scripts/performance/build.mjs && node scripts/e2e-server.mjs"
      : "node scripts/e2e-server.mjs",
    ...(diagnostic ? { env: { CLUB_TEST_ASSETS: ".local/performance-dist" } } : {}),
    url: baseURL,
    ignoreHTTPSErrors: https,
    reuseExistingServer: false,
    timeout: 120000,
  },
});
