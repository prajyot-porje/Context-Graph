import { defineConfig, devices } from "@playwright/test";
import { browserFixtureOrigin } from "./tests/browser-fixture";
export default defineConfig({
  testDir: "tests/e2e",
  timeout: 120000,
  expect: { timeout: 20000 },
  workers: 1,
  use: {
    baseURL: browserFixtureOrigin,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  reporter: [["list"], ["html", { open: "never" }]],
  webServer: {
    command: `node --import tsx scripts/test-server.mts${process.env.TEST_APP_MODE === "production" ? " --production" : ""}`,
    url: `${browserFixtureOrigin}/login`,
    reuseExistingServer: false,
    timeout: 180000,
  },
});
