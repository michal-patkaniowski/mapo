// The browser tests: what a reader does in a built page. They run in their own CI job, not in `npm test` (see CONTRIBUTING).
// MAPO_BROWSER=chrome (or msedge) uses a browser already installed instead of Playwright's own download.
import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "e2e",
  testMatch: "*.spec.mjs",
  globalSetup: "./e2e/global-setup.mjs",
  fullyParallel: true,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["list"], ["github"]] : "list",
  use: {
    channel: process.env.MAPO_BROWSER || undefined,
    viewport: { width: 1400, height: 900 },
    reducedMotion: "reduce", // the graph styles animate; the tests look at states, not at motion
    colorScheme: "light",
  },
  projects: [{ name: "chromium", use: { browserName: "chromium" } }],
});
