import { defineConfig } from "@playwright/test";

/** The same two-player tests against the deployed game. Run after each deploy. */
export default defineConfig({
  testDir: "e2e",
  workers: 1,
  // The overlay the tests read refreshes once a second, and software rendering is slow.
  expect: { timeout: 10_000 },
  use: { baseURL: "https://farm-game-62o.pages.dev" },
});
