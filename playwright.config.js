import { randomUUID } from "node:crypto";
import { defineConfig, devices } from "@playwright/test";

// The test server never reuses the local database, password or SMTP account.
process.env.CW_TEST_PASSWORD ||= randomUUID();

export default defineConfig({
  testDir: "./tests/e2e",
  timeout: 30_000,
  expect: {
    timeout: 5_000,
  },
  fullyParallel: true,
  reporter: [["list"], ["html", { open: "never" }]],
  use: {
    baseURL: "http://127.0.0.1:4198",
    trace: "on-first-retry",
  },
  webServer: {
    command: "npm run build && npm run preview",
    env: {
      PORT: "4198",
      DATABASE_PATH: "test-results/database-" + randomUUID() + "/test.sqlite",
      ADMIN_PASSWORD: process.env.CW_TEST_PASSWORD,
      SMTP_HOST: "",
    },
    reuseExistingServer: false,
    timeout: 120_000,
    url: "http://127.0.0.1:4198",
  },
  projects: [
    {
      name: "chromium-desktop",
      use: { ...devices["Desktop Chrome"] },
    },
    {
      name: "chromium-mobile",
      use: { ...devices["Pixel 7"] },
    },
  ],
});
