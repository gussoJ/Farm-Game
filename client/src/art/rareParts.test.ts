import { readFileSync, statSync } from "node:fs";
import type { BufferGeometry } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { beforeAll, describe, expect, test, vi } from "vitest";
import { DEFAULT_LOOKS, type ExtraId, type Look, LOOKS } from "../../../shared/looks";
import { type FarmerBody, farmerOf, type Piece, piecesOf, readBody, readRare } from "./farmerParts";
import { createRare } from "./models";
import { farmerColor } from "./palette";
import type { RareShapes } from "./rareParts";

const urlOf = (name: string) => new URL(`../../public/assets/models/${name}`, import.meta.url);
const open = (name: string) => new GLTFLoader().parseAsync(new Uint8Array(readFileSync(urlOf(name))).buffer, "");
/** PHASE16.md, section 10: what the file may weigh, and the most triangles of an extra. */
const BUDGET = { bytes: 400 * 1024, extra: 600 };
const EXTRAS = LOOKS.extras.slice(1).map(({ id }) => id as ExtraId);
const LISTS = [["head", "heads", 1], ["top", "tops", 2], ["trousers", "trousers", 3]] as const;

let bodies: readonly FarmerBody[] = [];
let shapes: RareShapes = () => [];
beforeAll(async () => {
  bodies = await Promise.all(["farmer.glb", "farmwoman.glb"].map(async (file) => readBody(await open(file))));
  shapes = readRare(await open("rare.glb"));
});

const trianglesIn = (pieces: readonly Piece[]): number => pieces.reduce((sum, { geometry }) => sum + geometry.getAttribute("position").count / 3, 0);
const change = (look: Look, place: number, value: number) => look.with(place, value) as unknown as Look;
const plain = (body: number): Look => change(DEFAULT_LOOKS[0], 0, body);
const withExtra = (look: Look, id: ExtraId): Look => change(look, 8, LOOKS.extras.findIndex((row) => row.id === id));
const wornBy = (body: number, look: Look): readonly Piece[] => {
  const wearer = bodies[body];
  if (!wearer) throw new Error(`No body ${body}`);
  return piecesOf(wearer, look, shapes);
};
/** Heights of every corner of the pieces that `look` has and `before` has not, by color. */
const added = (body: number, look: Look, before: Look): number[] => {
  const known = wornBy(body, before).length;
  return wornBy(body, look).slice(known).flatMap(({ geometry }) => heights(geometry));
};
const heights = (geometry: BufferGeometry): number[] => Array.from({ length: geometry.getAttribute("position").count }, (_, at) => geometry.getAttribute("position").getY(at));
const lowest = (values: readonly number[]): number => values.reduce((a, b) => Math.min(a, b), Infinity);
const highest = (values: readonly number[]): number => values.reduce((a, b) => Math.max(a, b), -Infinity);

describe.each([0, 1])("the rare things on body %i", (body) => {
  const rows = LISTS.flatMap(([list, rowsOf, place]) => LOOKS.bodies[body as 0 | 1][rowsOf].map((row, index) => ({ list, rowsOf, place, row, index, isRare: "rare" in row })));

  test("every suit part can be put on, in colors the palette knows, and none is heavier than the heaviest pack part of its kind", () => {
    const weigh = ({ place, index }: (typeof rows)[number]): number => trianglesIn(wornBy(body, change(plain(body), place, index))) - trianglesIn(wornBy(body, plain(body)));
    for (const [list] of LISTS) {
      const own = rows.filter((each) => each.list === list);
      const most = Math.max(...own.filter(({ isRare }) => !isRare).map(weigh));
      for (const each of own.filter(({ isRare }) => isRare)) expect(weigh(each), `${list} ${each.row.id}`).toBeLessThanOrEqual(most);
    }
    for (const { place, index, isRare } of rows) {
      if (isRare) for (const { color } of wornBy(body, change(plain(body), place, index))) expect(farmerColor(color, DEFAULT_LOOKS[0]), color).toBeGreaterThanOrEqual(0);
    }
  });

  test("a rare part keeps its own colors, whatever the look's say", () => {
    for (const { list, place, index, isRare } of rows) {
      if (!isRare || list === "head") continue;
      const own = wornBy(body, change(plain(body), place, index)).map(({ color }) => color);
      const others = wornBy(body, plain(body)).map(({ color }) => color);
      const count = (colors: readonly string[], name: string) => colors.filter((color) => color === name).length;
      // Nothing of the part itself is in the color of tops or trousers: only what the other lists' plain parts bring.
      expect(count(own, list === "top" ? "Top" : "Trousers"), `${list} ${index}`).toBeLessThan(count(others, list === "top" ? "Top" : "Trousers"));
    }
  });

  test("an extra is one small thing: at most 600 triangles more", () => {
    for (const id of EXTRAS) {
      const more = trianglesIn(wornBy(body, withExtra(plain(body), id))) - trianglesIn(wornBy(body, plain(body)));
      expect(more, id).toBeLessThanOrEqual(BUDGET.extra);
      for (const { color } of wornBy(body, withExtra(plain(body), id))) expect(farmerColor(color, DEFAULT_LOOKS[0]), color).toBeGreaterThanOrEqual(0);
      expect(shapes(`extra-${id === "haloWings" ? "halo" : id}`).length + shapes(`${body === 0 ? "man" : "woman"}-extra-${id}`).length, id).toBeGreaterThan(0);
    }
  });

  test("whatever is on the head, a horn and a plunger grow out of its top and a halo clears it", () => {
    LOOKS.bodies[body as 0 | 1].heads.forEach((head, index) => {
      const look = change(plain(body), 1, index);
      const wearer = bodies[body];
      if (!wearer) throw new Error("no body");
      const top = highest(wornBy(body, look).flatMap(({ geometry }) => heights(geometry)));

      const halo = added(body, withExtra(look, "haloWings"), look).filter((height) => height > 1.62);
      const horn = added(body, withExtra(look, "unicornHorn"), look);

      expect(lowest(halo), `halo over ${head.id}`).toBeGreaterThan(top);
      expect(lowest(horn), `horn in ${head.id}`).toBeLessThan(top);
      expect(highest(horn), `horn on ${head.id}`).toBeGreaterThan(top - 0.08);
      expect(lowest(horn), `horn on ${head.id}`).toBeGreaterThan(1.6);
    });
  });

  test("the peg leg takes the left leg from the knee down away, whatever trousers are worn, and stands on the ground", () => {
    const wearer = bodies[body];
    if (!wearer) throw new Error("no body");
    LOOKS.bodies[body as 0 | 1].trousers.forEach((row, index) => {
      const look = withExtra(change(plain(body), 3, index), "pegLeg");
      const toy = shapes(`${body === 0 ? "man" : "woman"}-extra-pegLeg`);
      const rest = wornBy(body, look).slice(0, -toy.length);

      // On the left, +x, nothing of the leg is left near the ground; on the right it all is, a chicken's toes a little over the middle.
      const near = rest.flatMap(({ geometry }) => Array.from({ length: geometry.getAttribute("position").count }, (_, at) => at).filter((at) => geometry.getAttribute("position").getY(at) < 0.35).map((at) => geometry.getAttribute("position").getX(at)));
      expect(near.filter((x) => x > 0.06), row.id).toEqual([]);
      expect(near.filter((x) => x < -0.01).length, row.id).toBeGreaterThan(20);
      expect(lowest(toy.flatMap(({ geometry }) => heights(geometry)))).toBeCloseTo(0, 1);
    });
  });
});

test("their file is within its budget", () => {
  expect(statSync(urlOf("rare.glb")).size).toBeLessThanOrEqual(BUDGET.bytes);
});

test("a farmer with everything on is still one mesh and one gun, and only a peg leg has no left foot for a boot", () => {
  const look = withExtra([1, 14, 11, 9, 1, 0, 0, 6, 0], "unicornHorn");

  const farmer = farmerOf({ bodies, shapes }, look);

  expect(farmer.root.getObjectsByProperty("type", "SkinnedMesh")).toHaveLength(2);
  expect(farmer.hasLeftFoot).toBe(true);
  expect(farmerOf({ bodies, shapes }, withExtra(look, "pegLeg")).hasLeftFoot).toBe(false);
});

describe("the file of rare things", () => {
  const rare = withExtra(DEFAULT_LOOKS[0], "plunger");

  test("is fetched once, and only when a look first needs it", async () => {
    const load = vi.fn(() => Promise.resolve(shapes));
    const file = createRare(load);

    expect(file.isReadyFor(DEFAULT_LOOKS[0])).toBe(true);
    expect(load).not.toHaveBeenCalled();
    expect([file.isReadyFor(rare), file.isReadyFor(rare)]).toEqual([false, false]);
    await vi.waitFor(() => {
      expect(file.isReadyFor(rare)).toBe(true);
    });
    expect(load).toHaveBeenCalledOnce();
    expect(file.shapes()).toBe(shapes);
  });

  test("is asked for again a while after it could not be had", async () => {
    vi.useFakeTimers();
    const said = vi.spyOn(console, "error").mockReturnValue(undefined);
    const load = vi.fn(() => Promise.reject<RareShapes>(new Error("offline")));
    const file = createRare(load);

    file.isReadyFor(rare);
    await vi.advanceTimersByTimeAsync(100);
    file.isReadyFor(rare);
    expect(load).toHaveBeenCalledOnce();
    await vi.advanceTimersByTimeAsync(6000);
    file.isReadyFor(rare);

    expect(load).toHaveBeenCalledTimes(2);
    expect(said).toHaveBeenCalled();
    vi.useRealTimers();
    said.mockRestore();
  });
});
