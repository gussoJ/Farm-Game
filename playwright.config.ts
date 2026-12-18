import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "e2e",
  // The play script is run on its own, with `npm run play`.
  testIgnore: "play/**",
  // Each test already renders two or three 3D windows, so running tests side by side would starve them.
  workers: 1,
  // The overlay the tests read refreshes only once a second.
  expect: { timeout: 10_000 },
  use: {
    baseURL: "http://localhost:5173",
    // Draws on the Mac's graphics chip. Without this, headless Chrome draws in software at a few frames a second.
    launchOptions: { args: ["--use-angle=metal", "--enable-gpu"] },
  },
  webServer: [
    { command: "npm run dev:server", port: 8787, reuseExistingServer: true },
    { command: "npm run dev:client", port: 5173, reuseExistingServer: true },
  ],
});
