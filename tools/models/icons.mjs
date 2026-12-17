// Draws only the icons again, from the models the game already has. Needs none of the packs.
//   node tools/models/icons.mjs
import { writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";
import { createServer } from "vite";

const here = path.dirname(fileURLToPath(import.meta.url));
const assets = path.resolve(here, "../../client/public/assets");

const server = await createServer({ root: here, configFile: false, logLevel: "error", server: { port: 0, host: "127.0.0.1", fs: { strict: false } } });
await server.listen();
const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  page.on("pageerror", (error) => console.error(error.message));
  await page.goto(`http://127.0.0.1:${server.httpServer.address().port}/convert.html`);
  await page.waitForFunction(() => "drawIcons" in window);
  const icons = await page.evaluate((folder) => window.drawIcons(folder), path.join(assets, "models"));
  for (const [name, data] of Object.entries(icons)) await writeFile(path.join(assets, "icons", `${name}.png`), Buffer.from(data, "base64"));
  console.log(`${Object.keys(icons).length} icons drawn`);
} finally {
  await browser.close();
  await server.close();
}
