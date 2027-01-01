import { defineConfig } from "@playwright/test";
import { readOptions } from "./options";

// Ports of their own, so a play run never meets a dev server or the e2e tests.
const SERVER = Number(process.env["PLAY_SERVER_PORT"] ?? 8790);
const CLIENT = Number(process.env["PLAY_CLIENT_PORT"] ?? 5180);
/** Another server config, for a test that needs a farm set up its own way. */
const SERVER_CONFIG = process.env["PLAY_SERVER_CONFIG"] ?? "server/wrangler.jsonc";
const options = readOptions();
const vars = [
  `DEV_DAY_SPEED:${options.daySpeed}`,
  `DEV_DUSK_SPEED:${options.duskSpeed}`,
  `DEV_NIGHT_SPEED:${options.nightSpeed}`,
  `DEV_START_DAY:${options.startDay}`,
  `DEV_SEED:${options.seed}`,
  `DEV_POINTS:${options.points}`,
  `DEV_TOY:${options.toy}`,
  // Left out at 0, since the switch would then empty the purse.
  ...(options.purse > 0 ? [`DEV_PURSE:${options.purse}`] : []),
].map((each) => `--var ${each}`);

export default defineConfig({
  testDir: ".",
  testMatch: "play.ts",
  workers: 1,
  timeout: 0,
  reporter: "line",
  use: {
    baseURL: `http://localhost:${CLIENT}`,
    viewport: { width: 1280, height: 720 },
    // Draws on the Mac's graphics chip. Without this, headless Chrome draws in software at a few frames a second.
    launchOptions: { args: ["--use-angle=metal", "--enable-gpu"] },
  },
  webServer: [
    {
      command: `npx wrangler dev --config ${SERVER_CONFIG} --port ${SERVER} --inspector-port ${SERVER + 1000} ${vars.join(" ")}`,
      cwd: "../..",
      port: SERVER,
      reuseExistingServer: false,
    },
    {
      command: `npx vite client --port ${CLIENT} --strictPort`,
      cwd: "../..",
      port: CLIENT,
      reuseExistingServer: false,
      env: { VITE_SERVER_URL: `ws://localhost:${SERVER}` },
    },
  ],
});
