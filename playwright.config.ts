import { existsSync, readFileSync } from "node:fs";
import dotenv from "dotenv";
import { defineConfig, devices } from "@playwright/test";

// Test settings: a Neon branch and Clerk test keys. Set before the web server
// starts, so it inherits them and they win over .env.local. In CI there is no
// .env.e2e; the variables come from the environment.
dotenv.config({ path: ".env.e2e", override: true, quiet: true });

// These tests write to the database. Refuse to run against the everyday one.
function dbHost(url: string | undefined) {
  return url ? new URL(url).hostname.replace("-pooler", "") : null;
}
if (existsSync(".env.local")) {
  const local = dotenv.parse(readFileSync(".env.local"));
  const host = dbHost(process.env.DATABASE_URL);
  if (!host || host === dbHost(local.DATABASE_URL)) {
    throw new Error(
      "DATABASE_URL in .env.e2e must point to a separate Neon branch, not the database in .env.local.",
    );
  }
}

/**
 * See https://playwright.dev/docs/test-configuration.
 */
export default defineConfig({
  testDir: "./tests",
  globalSetup: "./tests/global-setup.ts",
  /* Fail the build on CI if you accidentally left test.only in the source code. */
  forbidOnly: !!process.env.CI,
  /* Retry on CI only */
  retries: process.env.CI ? 2 : 0,
  /* One at a time: the tests share one user and their list. */
  workers: 1,
  /* Reporter to use. See https://playwright.dev/docs/test-reporters */
  reporter: process.env.CI ? [["list"], ["github"], ["html"]] : "html",
  /* Shared settings for all the projects below. See https://playwright.dev/docs/api/class-testoptions. */
  use: {
    /* Base URL to use in actions like `await page.goto('')`. */
    baseURL: "http://localhost:3000",

    /* Collect trace when retrying the failed test. See https://playwright.dev/docs/trace-viewer */
    // Not in CI: the repo's reports are public, and traces hold session cookies.
    trace: process.env.CI ? "off" : "on-first-retry",
    screenshot: "only-on-failure",
  },

  /* Configure projects for major browsers */
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },

    /* Test against mobile viewports. */
    // {
    //   name: 'Mobile Chrome',
    //   use: { ...devices['Pixel 5'] },
    // },
    // {
    //   name: 'Mobile Safari',
    //   use: { ...devices['iPhone 12'] },
    // },

    /* Test against branded browsers. */
    // {
    //   name: 'Microsoft Edge',
    //   use: { ...devices['Desktop Edge'], channel: 'msedge' },
    // },
    // {
    //   name: 'Google Chrome',
    //   use: { ...devices['Desktop Chrome'], channel: 'chrome' },
    // },
  ],

  /* Run your local dev server before starting the tests */
  webServer: {
    command: process.env.CI ? "npm run build && npm run start" : "npm run dev",
    url: "http://localhost:3000",
    // Never reuse a running dev server: it would be using .env.local's database.
    reuseExistingServer: false,
    // CI does a full production build first.
    timeout: process.env.CI ? 300_000 : 120_000,
  },
});
