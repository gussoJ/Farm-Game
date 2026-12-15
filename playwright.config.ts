import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "e2e",
  // Each test already renders two or three 3D windows in software, so running tests side by side times out.
  workers: 1,
  // The overlay the tests read refreshes once a second, and software rendering is slow.
  expect: { timeout: 10_000 },
  use: { baseURL: "http://localhost:5173" },
  webServer: [
    { command: "npm run dev:server", port: 8787, reuseExistingServer: true },
    { command: "npm run dev:client", port: 5173, reuseExistingServer: true },
  ],
});
