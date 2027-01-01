import { expect, test } from "vitest";
import { tileCenter } from "../../../shared/field";
import type { Harvester, Lob, MoleAct } from "../../../shared/state";
import { aBeetle, aCrow, aMole, aSlug } from "../../../shared/testWorld";
import { calling, charging, createNightEars, nightLoops, scurrying, spat } from "./night";

const here = { x: 0, z: 0 };

test("a crow calls when it comes in and when it dares to come back, and is quiet otherwise", () => {
  const scared = aCrow({ act: "flee", since: 1 });

  expect(calling([], [scared])).toEqual([scared]);
  expect(calling([scared], [aCrow({ act: "flee", since: 2 })])).toEqual([]);
  expect(calling([scared], [aCrow()])).toHaveLength(1);
  expect(calling([aCrow()], [aCrow({ x: 3 })])).toEqual([]);
});

test("wings are heard from the closest crow in the air", () => {
  const crows = [aCrow({ id: 1, x: 9 }), aCrow({ id: 2, x: 3 }), aCrow({ id: 3, x: 1, height: 0 })];

  expect(nightLoops([], crows, [], here).wings).toMatchObject({ id: 2 });
  expect(nightLoops([], [aCrow({ height: 0 })], [], here).wings).toBeNull();
});

test("chewing is heard only from slugs at a wall, not from slugs at a crop", () => {
  const atCrop = aSlug({ ...tileCenter(0), act: "eat" });
  const atWall = aSlug({ id: 4, x: 0, z: 8, act: "eat" });

  expect(nightLoops([atCrop], [], [], here).chew).toBeNull();
  expect(nightLoops([atCrop, atWall], [], [], here).chew).toMatchObject({ id: 4 });
  expect(nightLoops([aSlug({ id: 4, x: 0, z: 8 })], [], [], here).chew).toBeNull();
});

test("digging is heard from the closest mound, and not from a mole that is up", () => {
  const mole = (id: number, x: number, act: MoleAct) => aMole({ id, x, act });

  expect(nightLoops([], [], [mole(1, 9, "tunnel"), mole(2, 3, "tunnel"), mole(3, 1, "blink")], here).digging).toMatchObject({ id: 2 });
  expect(nightLoops([], [], [mole(3, 1, "blink")], here).digging).toBeNull();
});

test("a beetle is heard charging once, when its charge begins, and never if its scrape is cut short", () => {
  const scraping = aBeetle({ act: "scrape", since: 0.8 });
  const offItGoes = aBeetle({ act: "charge" });

  expect(charging([scraping], [offItGoes])).toEqual([offItGoes]);
  expect(charging([offItGoes], [aBeetle({ act: "charge", since: 0.2 })])).toEqual([]);
  expect(charging([scraping], [aBeetle({ act: "scrape", since: 0.8, staggered: 1.8 })])).toEqual([]);
  expect(charging([scraping], [])).toEqual([]);
});

test("a spit is heard once, when its glob leaves the spitter, and a clod is no spit", () => {
  const glob: Lob = { id: 7, kind: "glob", from: { x: 1, z: 2 }, to: { x: 6, z: 2 }, since: 0, seconds: 0.9, by: 5 };

  expect(spat([], [glob])).toEqual([glob]);
  expect(spat([glob], [{ ...glob, since: 0.1 }])).toEqual([]);
  expect(spat([], [{ ...glob, kind: "clod" }])).toEqual([]);
  expect(spat([], [])).toEqual([]);
});

test("a spit, a charge or a call is heard once, not again after a lost connection, and nothing under way is heard on joining", () => {
  const glob: Lob = { id: 7, kind: "glob", from: { x: 1, z: 2 }, to: { x: 6, z: 2 }, since: 0, seconds: 0.9, by: 5 };
  const busy = { slugs: [], crows: [aCrow()], beetles: [aBeetle({ act: "charge" })], lobs: [glob], harvesters: [] };
  const quiet = { slugs: [], crows: [], beetles: [], lobs: [], harvesters: [] };
  const ears = createNightEars();

  expect(ears.hear(quiet)).toEqual([]);
  expect(ears.hear(busy)).toEqual([
    { name: "crowCall", at: busy.crows[0] },
    { name: "charge", at: busy.beetles[0] },
    { name: "spat", at: glob.from },
  ]);
  expect(ears.hear(null)).toEqual([]);
  expect(ears.hear(busy)).toEqual([]);

  ears.forget();
  expect(ears.hear(busy)).toEqual([]);
});

test("a harvester pest is heard once, as it comes, and one with a gold sack by its jingle", () => {
  const thief: Harvester = { ...here, id: 7, hp: 35, maxHp: 35, act: "run", since: 0, angle: 0, slowed: 0, loot: null };
  const quiet = { crows: [], beetles: [], lobs: [], harvesters: [] };
  const ears = createNightEars();
  ears.hear(quiet);

  const heard = ears.hear({ ...quiet, harvesters: [thief, { ...thief, id: 8, loaded: true }] });

  expect(heard.map(({ name }) => name)).toEqual(["harvesterCame", "sackCame"]);
  expect(ears.hear({ ...quiet, harvesters: [{ ...thief, x: 2 }] })).toEqual([]);
  expect(scurrying([thief], [thief])).toEqual([]);
});
