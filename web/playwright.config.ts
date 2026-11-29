import { defineConfig, devices } from "@playwright/test";

// The smoke test drives the built page against a running backend (`brain web --model mock`
// on 127.0.0.1:8000, started by CI or by hand); it starts only the page itself.
export default defineConfig({
  testDir: "e2e",
  timeout: 120_000,
  retries: 0,
  reporter: [["list"]],
  use: { baseURL: "http://localhost:3000", trace: "retain-on-failure" },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: "npm run start -- --port 3000",
    url: "http://localhost:3000",
    reuseExistingServer: true,
    timeout: 120_000,
  },
});
