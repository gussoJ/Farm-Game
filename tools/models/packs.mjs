// What every tool here needs: the packs' files by the end of their names, and the page that does the converting.
import { readdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";
import { createServer } from "vite";

const here = path.dirname(fileURLToPath(import.meta.url));

/** The unzipped packs in `folder`: finds a source file, and turns a kit's pieces into jobs for the page. */
export async function openPacks(folder) {
  const files = (await readdir(folder, { recursive: true })).map((file) => path.join(folder, file));
  /** Finds a source file by the end of its path, so pack folder names do not matter. */
  function find(ending) {
    const matches = files.filter((file) => file.endsWith(`/${ending}`) && !file.includes("Humanoid Rig"));
    if (matches.length !== 1) throw new Error(`Expected one ${ending}, found ${matches.length}`);
    return matches[0];
  }
  const prop = ({ from, ...piece }) => ({ ...piece, file: find(`${from.includes("/") ? from : `FBX/${from}`}.fbx`) });
  const kits = (models) => ({ kind: "props", models: Object.entries(models).map(([name, pieces]) => ({ name, pieces: pieces.map(prop) })) });
  /** A monster reshaped by its recipe in bodies.mjs, with these clips. */
  const body = (name, { from, pieces = [], ...recipe }) => ({ kind: "body", name, ...recipe, file: find(from), pieces: pieces.map(prop) });
  return { find, prop, kits, body };
}

/** Opens the page, gives `work` the page and a function that turns one job into a file's bytes and notes, and closes it again. */
export async function withConverter(work) {
  const server = await createServer({ root: here, configFile: false, logLevel: "error", server: { port: 0, host: "127.0.0.1", fs: { strict: false } } });
  await server.listen();
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    page.on("pageerror", (error) => console.error(error.message));
    await page.goto(`http://127.0.0.1:${server.httpServer.address().port}/convert.html`);
    await page.waitForFunction(() => "convert" in window && "drawIcons" in window);
    const convert = async (job) => {
      const { data, notes } = await page.evaluate((each) => window.convert(each), job);
      return { bytes: Buffer.from(data, "base64"), notes };
    };
    return await work({ page, convert });
  } finally {
    await browser.close();
    await server.close();
  }
}
