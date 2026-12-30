// Makes the one model that is from no pack, and draws the icons again from the models the game has. Needs none of the packs.
//   node tools/models/icons.mjs [names of the icons to write, such as wobbler]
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
  await page.waitForFunction(() => "convert" in window && "drawIcons" in window);
  const toy = await page.evaluate(() => window.convert({ kind: "toy" }));
  await writeFile(path.join(assets, "models", "wobbler.glb"), Buffer.from(toy.data, "base64"));
  const icons = await page.evaluate((folder) => window.drawIcons(folder), path.join(assets, "models"));
  const wanted = process.argv.slice(2);
  const written = Object.entries(icons).filter(([name]) => wanted.length === 0 || wanted.includes(name));
  for (const [name, data] of written) await writeFile(path.join(assets, "icons", `${name}.png`), Buffer.from(data, "base64"));
  console.log(`${written.length} icons drawn`);
} finally {
  await browser.close();
  await server.close();
}
