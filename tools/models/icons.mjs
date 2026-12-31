// Makes the one model that is from no pack, and draws the icons again from the models the game has. Needs none of the packs.
//   node tools/models/icons.mjs [names of the icons to write, such as wobbler]
import { writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { withConverter } from "./packs.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const assets = path.resolve(here, "../../client/public/assets");

await withConverter(async ({ page, convert }) => {
  const toy = await convert({ kind: "toy" });
  await writeFile(path.join(assets, "models", "wobbler.glb"), toy.bytes);
  const icons = await page.evaluate((folder) => window.drawIcons(folder), path.join(assets, "models"));
  const wanted = process.argv.slice(2);
  const written = Object.entries(icons).filter(([name]) => wanted.length === 0 || wanted.includes(name));
  for (const [name, data] of written) await writeFile(path.join(assets, "icons", `${name}.png`), Buffer.from(data, "base64"));
  console.log(`${written.length} icons drawn`);
});
