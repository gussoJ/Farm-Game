import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "e2e",
  use: { baseURL: "http://localhost:5173" },
  webServer: [
    { command: "npm run dev:server", port: 8787, reuseExistingServer: true },
    { command: "npm run dev:client", port: 5173, reuseExistingServer: true },
  ],
});
