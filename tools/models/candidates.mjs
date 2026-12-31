// Builds the bodies the owner chooses from into a folder outside the game, so nothing reaches a player before it is picked.
//   node tools/models/candidates.mjs <folder with the unzipped packs> <folder to write to> [names, such as mole-dog]
// Each becomes one file. The recipes are in bodies.mjs.
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { bodies } from "./bodies.mjs";
import { openPacks, withConverter } from "./packs.mjs";

const [packs, output, ...wanted] = process.argv.slice(2);
if (!packs || !output) throw new Error("Usage: node tools/models/candidates.mjs <folder with the unzipped packs> <folder to write to> [names]");
for (const name of wanted) if (!bodies[name]) throw new Error(`There is no ${name}. Choose from ${Object.keys(bodies).join(", ")}`);

const { find, prop, kits } = await openPacks(path.resolve(packs));
/** A monster reshaped, or a kit like any other. */
const jobOf = (name, { from, pieces, ...recipe }) =>
  from ? { kind: "body", name, ...recipe, file: find(from), pieces: (pieces ?? []).map(prop) } : kits({ [name]: pieces });

await withConverter(async ({ convert }) => {
  await mkdir(output, { recursive: true });
  for (const [name, recipe] of Object.entries(bodies).filter(([each]) => wanted.length === 0 || wanted.includes(each))) {
    const { bytes } = await convert(jobOf(name, recipe));
    await writeFile(path.join(output, `${name}.glb`), bytes);
    console.log(`${name}  ${(bytes.length / 1024).toFixed(0)} KB`);
  }
});
