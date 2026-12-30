// Turns Quaternius source files into the few small GLB files the game loads.
//   node tools/models/convert.mjs <folder with the unzipped packs> [names of the files to make, such as defense.glb]
// Without names it makes everything, and the icons too.
// The packs are not in this repository. docs/PROGRESS.md says where to get them.
import { mkdir, readdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";
import { createServer } from "vite";
import { compact } from "./compact.mjs";
import { defense } from "./defense.mjs";
import { extras } from "./extras.mjs";
import { garden } from "./garden.mjs";
import { kitchen, tools, van } from "./kits.mjs";
import { land } from "./land.mjs";
import { farmers } from "./wardrobe.mjs";
import { world, worldProps } from "./world.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const output = path.resolve(here, "../../client/public/assets/models");
const packs = process.argv[2] && path.resolve(process.argv[2]);
if (!packs) throw new Error("Usage: node tools/models/convert.mjs <folder with the unzipped packs>");

const files = (await readdir(packs, { recursive: true })).map((file) => path.join(packs, file));
/** Finds a source file by the end of its path, so pack folder names do not matter. */
function find(ending) {
  const matches = files.filter((file) => file.endsWith(`/${ending}`) && !file.includes("Humanoid Rig"));
  if (matches.length !== 1) throw new Error(`Expected one ${ending}, found ${matches.length}`);
  return matches[0];
}

const props = [
  ...["Carrot", "Tomato", "Pumpkin"].flatMap((crop) => ["1", "2", "3", "4", "Crop"].map((stage) => `${crop}_${stage}`)),
  ...["SmallBarn", "OpenBarn", "ChickenCoop", "Well", "Fence", "Silo", "Windmill"],
  ...["CommonTree_1", "CommonTree_2", "CommonTree_3", "BirchTree_2", "PineTree_2", "Bush_1", "Bush_2"],
  ...["Grass_Short", "Flowers", "Rock_2", "Rock_Moss_4", "WoodLog", "TreeStump"],
];
/** Ripe fruit is drawn larger than life. At its true size it cannot be seen from the game's camera. */
const fruit = {
  Tomato_4: { material: "Red", size: 2.6 },
  Pumpkin_4: { material: "Orange", size: 1.6 },
};
const prop = ({ from, ...piece }) => ({ ...piece, file: find(`${from.includes("/") ? from : `FBX/${from}`}.fbx`) });
const kits = (models) => ({ kind: "props", models: Object.entries(models).map(([name, pieces]) => ({ name, pieces: pieces.map(prop) })) });
/** Cut from a character, or put together from props, or one of the pests this tool made before. */
const worn = (each) => (each.gltf ? { ...each, file: find(each.gltf) } : each.pest ? { ...each, file: path.join(output, `${each.pest}.glb`) } : prop(each));
const farmer = ({ skeleton, shooter, parts, ...body }) => ({
  ...{ kind: "farmer", ...body, skeleton: find(skeleton), shooter: worn(shooter) },
  parts: Object.entries(parts).map(([name, pieces]) => ({ name, pieces: pieces.map(worn) })),
});
const jobs = {
  "kitchen.glb": kits(kitchen),
  "tools.glb": kits(tools),
  "van.glb": kits(van),
  "defense.glb": kits(defense),
  "garden.glb": kits(garden),
  "land.glb": kits(land),
  "extras.glb": kits(extras),
  "world.glb": { kind: "props", models: [...worldProps.map((name) => ({ name, file: find(`FBX/${name}.fbx`) })), ...kits(world).models] },
  "props.glb": { kind: "props", models: props.map((name) => ({ name, file: find(`FBX/${name}.fbx`), fruit: fruit[name] })) },
  "slug.glb": {
    kind: "slug",
    file: find("Blob/glTF/PinkBlob.gltf"),
    clips: ["Idle", "Walk", "Bite_Front", "HitRecieve", "Death"],
  },
  "crow.glb": {
    kind: "crow",
    file: find("Flying/glTF/Pigeon.gltf"),
    clips: ["Fast_Flying", "Flying_Idle", "Headbutt", "HitReact", "Death"],
  },
  "magpie.glb": { kind: "magpie", file: find("Flying/glTF/Pigeon.gltf"), clips: ["Fast_Flying", "Flying_Idle", "Headbutt", "HitReact", "Death"] },
  "beetle.glb": { kind: "beetle", file: find("Blob/glTF/Mushnub.gltf"), clips: ["Idle", "Walk", "Bite_Front", "HitRecieve", "Death", "Jump"] },
  "ironback.glb": { kind: "beetle", file: find("Blob/glTF/Mushnub.gltf"), clips: ["Idle", "Walk", "Bite_Front", "HitRecieve", "Death", "Jump"], shape: { horn: 1.2, chipped: true, old: true } },
  // icons.mjs makes this one too, because it needs no pack.
  "wobbler.glb": { kind: "toy" },
  "spitter.glb": { kind: "spitter", file: find("Big/glTF/Frog.gltf"), clips: ["Idle", "Walk", "Duck", "Punch", "HitReact", "Death"] },
  // Last, because a slug and a crow sit on some of them.
  ...Object.fromEntries(Object.entries(farmers).map(([name, body]) => [name, farmer(body)])),
  // After the farmers, whose measures it takes and whose bones it hangs on. `bust` is how high a bikini sits.
  "rare.glb": {
    kind: "rare",
    bodies: [{ id: "man", file: path.join(output, "farmer.glb"), bust: 1.36 }, { id: "woman", file: path.join(output, "farmwoman.glb"), bust: 1.355 }],
    crow: path.join(output, "crow.glb"),
    wings: { triangles: 330, size: 0.9, lean: -48, raise: 34 },
  },
};

const wanted = process.argv.slice(3);
for (const name of wanted) if (!jobs[name]) throw new Error(`There is no ${name}. Choose from ${Object.keys(jobs).join(", ")}`);

const server = await createServer({ root: here, configFile: false, logLevel: "error", server: { port: 0, host: "127.0.0.1", fs: { strict: false } } });
await server.listen();
const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  page.on("pageerror", (error) => console.error(error.message));
  await page.goto(`http://127.0.0.1:${server.httpServer.address().port}/convert.html`);
  await page.waitForFunction(() => "convert" in window && "drawIcons" in window);
  await mkdir(output, { recursive: true });
  for (const [name, job] of Object.entries(jobs).filter(([each]) => wanted.length === 0 || wanted.includes(each))) {
    const { data, notes } = await page.evaluate((each) => window.convert(each), job);
    const written = Buffer.from(data, "base64");
    const bytes = job.kind === "farmer" ? compact(written) : written;
    await writeFile(path.join(output, name), bytes);
    console.log(`${name}  ${(bytes.length / 1024).toFixed(0)} KB`);
    for (const note of notes) console.log(`  ${note}`);
  }
  const icons = path.resolve(output, "../icons");
  await mkdir(icons, { recursive: true });
  const drawn = wanted.length === 0 ? await page.evaluate((folder) => window.drawIcons(folder), output) : {};
  for (const [name, data] of Object.entries(drawn)) {
    await writeFile(path.join(icons, `${name}.png`), Buffer.from(data, "base64"));
    console.log(`${name}.png`);
  }
} finally {
  await browser.close();
  await server.close();
}
