import { expect, test } from "vitest";
import { upgradeFarm, upgradeSlug } from "./migrate";
import { orderFor } from "./economy";
import { SAVED_IN_M1 } from "./savedInM1";
import { SAVED_IN_M2 } from "./savedInM2";
import { newFarm } from "./state";
import { run, testWorld } from "./testWorld";

test("a farm saved in milestone 1 keeps everything it had", () => {
  const farm = upgradeFarm(SAVED_IN_M1);

  expect(farm).toMatchObject({
    version: 3,
    day: 5,
    phase: "night",
    secondsLeft: 61.5,
    seeds: { carrot: 7, tomato: 0, pumpkin: 0 },
    crops: { carrot: 9, tomato: 0, pumpkin: 0 },
    byproducts: { carrot: 33, tomato: 0, pumpkin: 0 },
    tiles: SAVED_IN_M1.tiles,
    slugs: SAVED_IN_M1.slugs.map((slug) => upgradeSlug({ ...slug, full: false })),
    slugsToCome: 4,
    nextId: 13,
    report: { harvested: 2, eaten: 1, trampled: 0, earned: 0 },
  });
  expect(farm.order.soup).toBeGreaterThan(0);
});

test("a farm saved in milestone 2 keeps everything it had, down to the last number", () => {
  const { version, slugs, nextSlugIn, ...kept } = SAVED_IN_M2;

  const farm = upgradeFarm(SAVED_IN_M2);

  expect(farm).toMatchObject(kept);
  expect(farm.slugs).toEqual(slugs.map(upgradeSlug));
  expect(farm.slugs.map(({ act }) => act)).toEqual(["crawl", "leave"]);
  expect(farm.tonight?.waves[0]?.slugs).toHaveLength(SAVED_IN_M2.slugsToCome);
});

test("a farm saved in milestone 2 starts milestone 3 with an empty workshop", () => {
  expect(upgradeFarm(SAVED_IN_M2)).toMatchObject({
    version: 3,
    weapons: { crossbow: 0, mortar: 0 },
    tech: { bigCan: 0, quickStove: 0, sprinkler: 0, turret: 0 },
    walls: 0,
    structures: [],
    crows: [],
    crowsToCome: 0,
  });
});

test("a slug that was saved in the middle of the well finds its way out", () => {
  const away = { x: 11, z: 11 };

  const later = run(testWorld({ farm: upgradeFarm(SAVED_IN_M2), one: away, two: away }), 5);

  expect(later.farm.slugs.find(({ id }) => id === 70)?.x).toBeGreaterThan(-5);
});

test.each([SAVED_IN_M1, SAVED_IN_M2])("a farm upgraded from version $version has everything a new one has, and can be played on", (saved) => {
  const farm = upgradeFarm(saved);
  expect(Object.keys(farm).sort()).toEqual(Object.keys(newFarm(1)).sort());

  const away = { x: 11, z: 11 };
  const next = run(testWorld({ farm, one: away, two: away }), saved.secondsLeft + 1);
  expect(next.farm).toMatchObject({ phase: "morning", day: saved.day + 1 });
});

test.each(["morning", "day", "dusk", "night"])("a farm saved during the %s opens, saves, opens again and plays on", (phase) => {
  const saved = { ...SAVED_IN_M1, phase, secondsLeft: phase === "morning" ? 0 : 30 };

  const reopened = upgradeFarm(JSON.parse(JSON.stringify(upgradeFarm(saved))));

  expect(reopened).toEqual(upgradeFarm(saved));
  const ready = { x: 11, z: 11, ready: true };
  const later = run(testWorld({ farm: reopened, one: ready, two: ready }), 5);
  expect(later.farm.day).toBeGreaterThanOrEqual(SAVED_IN_M1.day);
  expect(later.farm.crops.carrot).toBe(SAVED_IN_M1.carrots);
});

test("an upgraded farm gets an order that fits its day", () => {
  const farm = upgradeFarm({ ...SAVED_IN_M1, day: 12 });

  expect(farm.order).toEqual(orderFor(12, SAVED_IN_M1.random)[0]);
});

test("a current farm is left exactly as it is", () => {
  const farm = newFarm(3);
  expect(upgradeFarm(farm)).toBe(farm);
});

test.each([[{ version: 99 }], [{}], [null], ["farm"]])("refuses to guess about %j", (saved) => {
  expect(() => upgradeFarm(saved)).toThrow("Unknown save version");
});
