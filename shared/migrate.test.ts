import { expect, test } from "vitest";
import { upgradeFarm } from "./migrate";
import { newFarm } from "./state";
import { run, testWorld } from "./testWorld";

/** Exactly what milestone 1 saved, written out by hand so it can never change along with the code. */
const SAVED_IN_M1 = {
  version: 1,
  day: 5,
  phase: "night",
  secondsLeft: 61.5,
  seeds: 7,
  carrots: 9,
  ammo: 33,
  tiles: Array.from({ length: 24 }, (_, index) => ({ crop: index < 3 ? "carrot" : null, grown: index === 0 ? 2 : 0, watered: index === 1 })),
  slugs: [{ id: 12, x: 3, z: -4, hp: 15, eating: 0 }],
  slugsToCome: 4,
  nextSlugIn: 9.5,
  report: { harvested: 2, eaten: 1, trampled: 0 },
  nextId: 13,
  random: 987654,
};

test("a farm saved in milestone 1 keeps everything it had", () => {
  const farm = upgradeFarm(SAVED_IN_M1);

  expect(farm).toMatchObject({
    version: 2,
    day: 5,
    phase: "night",
    secondsLeft: 61.5,
    seeds: { carrot: 7, tomato: 0, pumpkin: 0 },
    crops: { carrot: 9, tomato: 0, pumpkin: 0 },
    byproducts: { carrot: 33, tomato: 0, pumpkin: 0 },
    tiles: SAVED_IN_M1.tiles,
    slugs: SAVED_IN_M1.slugs,
    slugsToCome: 4,
    nextId: 13,
    report: { harvested: 2, eaten: 1, trampled: 0, earned: 0 },
  });
  expect(farm.order.soup).toBeGreaterThan(0);
});

test("an upgraded farm has everything a new one has, and can be played on", () => {
  const farm = upgradeFarm(SAVED_IN_M1);
  expect(Object.keys(farm).sort()).toEqual(Object.keys(newFarm(1)).sort());

  const away = { x: 11, z: 11 };
  const next = run(testWorld({ farm, one: away, two: away }), 62);
  expect(next.farm).toMatchObject({ phase: "morning", day: 6 });
});

test("a current farm is left exactly as it is", () => {
  const farm = newFarm(3);
  expect(upgradeFarm(farm)).toBe(farm);
});

test.each([[{ version: 99 }], [{}], [null], ["farm"]])("refuses to guess about %j", (saved) => {
  expect(() => upgradeFarm(saved)).toThrow("Unknown save version");
});
