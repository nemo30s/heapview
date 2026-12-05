import { defineConfig, devices } from "@playwright/test";

const port = 4321;

// End-to-end tests run against the built site, as GitHub Pages serves it. Build first. Astro runs
// one preview server per project, so a local run reuses one that is already up.
export default defineConfig({
  testDir: "e2e",
  forbidOnly: process.env["CI"] !== undefined,
  reporter: process.env["CI"] === undefined ? "list" : "github",
  use: { baseURL: `http://localhost:${port}/heapview/` },
  webServer: {
    command: `pnpm exec astro preview --port ${port}`,
    url: `http://localhost:${port}/heapview/`,
    reuseExistingServer: process.env["CI"] === undefined,
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
});
