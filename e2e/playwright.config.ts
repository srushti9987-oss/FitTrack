import { defineConfig } from "@playwright/test";

/**
 * End-to-end tests drive a RUNNING stack (web on WEB_URL, API on API_URL) backed by a throwaway database.
 * They create their own users with unique emails and never touch seeded or real data.
 * Email verification uses the API's dev-only outbox, which only exists with EMAIL_TRANSPORT=dev and NODE_ENV!=production.
 */
export default defineConfig({
  testDir: "./tests",
  timeout: 60_000,
  retries: process.env.CI ? 1 : 0,
  workers: 1,
  reporter: [["list"]],
  use: {
    baseURL: process.env.WEB_URL ?? "http://localhost:3000",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    launchOptions: process.env.PW_CHROMIUM_PATH ? { executablePath: process.env.PW_CHROMIUM_PATH } : {},
  },
});
