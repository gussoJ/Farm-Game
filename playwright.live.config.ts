import { defineConfig } from "@playwright/test";

/** The same two-player tests against the deployed game. Run after each deploy. */
export default defineConfig({
  testDir: "e2e",
  testIgnore: "play/**",
  workers: 1,
  // The overlay the tests read refreshes only once a second.
  expect: { timeout: 10_000 },
  use: {
    baseURL: "https://farm-game-62o.pages.dev",
    // Draws on the Mac's graphics chip. Without this, headless Chrome draws in software at a few frames a second.
    launchOptions: { args: ["--use-angle=metal", "--enable-gpu"] },
  },
});
