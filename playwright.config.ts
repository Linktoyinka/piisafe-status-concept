import { defineConfig, devices } from "@playwright/test";

const PORT = 3211;
const CI = Boolean(process.env.CI);

/**
 * End-to-end tests run against the production build (`npm run build` first)
 * with the in-memory MongoDB. Locally they use the installed Chrome; CI installs
 * Playwright's Chromium.
 */
export default defineConfig({
  testDir: "e2e",
  fullyParallel: false,
  workers: 1,
  retries: CI ? 1 : 0,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: CI ? [["github"], ["html", { open: "never" }]] : [["list"]],
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: "retain-on-failure",
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"], ...(CI ? {} : { channel: "chrome" }) },
    },
  ],
  webServer: {
    command: `npx next start -p ${PORT}`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: false,
    timeout: 180_000,
    // Every test signs in from the same address; lift the per-IP sandbox limit for the run.
    env: { CONSOLE_MAX_SANDBOXES_PER_HOUR: "1000" },
  },
});
