// What the measured farm costs the screen: every WebGL draw and triangle of every frame of a night, all passes together.
// From the repository's folder, with a server that makes the measured farm and a client of its own:
//   npx wrangler dev --config server/wrangler.jsonc --port 8921 --var DEV_TURRETS:80 --var DEV_DAY_SPEED:20
//   VITE_SERVER_URL=ws://localhost:8921 npx vite client --port 5321
//   node tools/measure/frame.mjs http://localhost:5321 [seconds of night to watch] [a look, as the browser keeps it]
// The budget is 220 draws and 2 million triangles (docs/PHASE17.md, section 1). Frames a second in a headless browser say little.
import { chromium } from "@playwright/test";

const [client = "http://localhost:5321", seconds = "60", look = ""] = process.argv.slice(2);
/** The heaviest farmer there is, of 8,660 triangles: long hair and beard, open shirt, beach shorts. */
const HEAVIEST = "[0,3,3,4,1,0,0,6,0]";

/** Runs in the page before the game: counts what each frame draws, whatever asks for it. */
function countDraws(chosen) {
  localStorage.setItem("farm-choices", JSON.stringify({ quality: "high", effects: 0, music: 0 }));
  localStorage.setItem("farm-look", chosen);
  const gl = WebGL2RenderingContext.prototype;
  let now = { calls: 0, triangles: 0 };
  window.frames = [];
  const count = (mode, corners, many = 1) => {
    now.calls += 1;
    if (mode === gl.TRIANGLES) now.triangles += (corners / 3) * many;
  };
  const watch = (owner, name, read) => {
    const real = owner[name];
    owner[name] = function (...given) {
      count(...read(given));
      return real.apply(this, given);
    };
  };
  watch(gl, "drawElements", ([mode, corners]) => [mode, corners]);
  watch(gl, "drawArrays", ([mode, , corners]) => [mode, corners]);
  watch(gl, "drawElementsInstanced", ([mode, corners, , , many]) => [mode, corners, many]);
  watch(gl, "drawArraysInstanced", ([mode, , corners, many]) => [mode, corners, many]);
  // A batch draws all its instances in one call of this extension, each with corners of its own.
  const extensionOf = gl.getExtension;
  const watched = new WeakSet();
  gl.getExtension = function (name) {
    const extension = extensionOf.call(this, name);
    if (!extension || name !== "WEBGL_multi_draw" || watched.has(extension)) return extension;
    watched.add(extension);
    const sum = (list, from, many) => Array.from({ length: many }, (_, index) => list[from + index]).reduce((total, each) => total + each, 0);
    watch(extension, "multiDrawElementsWEBGL", ([mode, counts, from, , , , many]) => [mode, sum(counts, from, many)]);
    watch(extension, "multiDrawArraysWEBGL", ([mode, , , counts, from, many]) => [mode, sum(counts, from, many)]);
    return extension;
  };
  const frame = () => {
    if (now.calls > 0) window.frames.push(now);
    now = { calls: 0, triangles: 0 };
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

const browser = await chromium.launch({ args: ["--use-angle=metal", "--enable-gpu"] });
try {
  const page = await (await browser.newContext({ viewport: { width: 1440, height: 810 } })).newPage();
  const problems = [];
  page.on("pageerror", (error) => problems.push(error.message));
  await page.addInitScript(countDraws, look || HEAVIEST);
  // The partner is the game's own bot, so one window is enough.
  await page.goto(`${client}/?bot=1`);
  await page.getByLabel("Your name").fill("Ann");
  await page.getByRole("button", { name: "Create a farm" }).click();
  await page.getByRole("button", { name: "Ready", exact: true }).click();
  await page.locator("#clock", { hasText: /night/i }).waitFor({ timeout: 120_000 });
  await page.evaluate(() => (window.frames.length = 0));
  await page.waitForTimeout(Number(seconds) * 1000);
  const frames = await page.evaluate(() => window.frames);
  const at = (key, share) => Math.round(frames.map((each) => each[key]).sort((a, b) => a - b)[Math.min(frames.length - 1, Math.floor(share * frames.length))] ?? 0);
  const spread = (key) => ({ median: at(key, 0.5), "95th": at(key, 0.95), most: at(key, 1) });
  if (frames.length === 0) throw new Error("No frame was drawn");
  console.log(JSON.stringify({ frames: frames.length, draws: spread("calls"), triangles: spread("triangles"), problems }));
} finally {
  await browser.close();
}
