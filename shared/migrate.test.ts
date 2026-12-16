import { expect, test } from "vitest";
import { upgradeFarm } from "./migrate";
import { orderFor } from "./economy";
import { SAVED_IN_M1 } from "./savedInM1";
import { newFarm } from "./state";
import { run, testWorld } from "./testWorld";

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
