import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { defineConfig, devices } from "@playwright/test";

// The end-to-end tests run the built Kinvila (`npm run build` first) on a port of
// their own, with a fresh, empty data folder each time, so they never touch a family's data.
const port = 8799;
const dataDir = mkdtempSync(join(tmpdir(), "kinvila-e2e-"));

export default defineConfig({
  testDir: "e2e",
  timeout: 30_000,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: `http://127.0.0.1:${port}`,
    locale: "en-US",
    timezoneId: "America/Los_Angeles",
    trace: "retain-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: "npm start",
    url: `http://127.0.0.1:${port}/api/health`,
    reuseExistingServer: false,
    timeout: 60_000,
    env: { PORT: String(port), HOST: "127.0.0.1", KINVILA_DATA_DIR: dataDir, KINVILA_TZ: "America/Los_Angeles" },
  },
});
