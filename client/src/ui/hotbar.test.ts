import { describe, expect, test } from "vitest";
import { viewOf } from "../../../shared/snapshot";
import type { Farm } from "../../../shared/state";
import { aStructure, testWorld } from "../../../shared/testWorld";
import { ammoIn, ammoOf, labelFor, slotView } from "./hotbar";

const tech = { bigCan: 0, quickStove: 0, sprinkler: 0, turret: 0 };
const viewWith = (farm: Partial<Farm> = {}) => viewOf(testWorld({ farm }), 0);

describe("what a key shows", () => {
  const armed = viewWith({ weapons: { crossbow: 1, mortar: 1 } });

  test("is the thing in hand, with the one that comes next first among the others", () => {
    expect(slotView("weapon", "crossbow", "crossbow", armed)).toEqual({ shown: "crossbow", others: ["mortar", "shooter"] });
  });

  test("is whatever pressing the key would bring back while something else is in hand", () => {
    expect(slotView("weapon", "seeds", "mortar", armed)).toEqual({ shown: "mortar", others: ["shooter", "crossbow"] });
    expect(slotView("weapon", "can", null, armed).shown).toBe("shooter");
  });

  test("leaves out weapons nobody has crafted", () => {
    expect(slotView("weapon", "shooter", null, viewWith())).toEqual({ shown: "shooter", others: [] });
  });

  test("is nothing while there is nothing to build", () => {
    expect(slotView("build", "seeds", null, viewWith())).toEqual({ shown: null, others: [] });
    expect(slotView("build", "seeds", null, viewWith({ walls: 2, tech: { ...tech, turret: 1 } }))).toEqual({ shown: "wall", others: ["turret"] });
  });
});

test("each weapon names its own ammo, and the Seed Shooter takes anything", () => {
  expect(ammoOf("shooter")).toEqual(["carrot", "tomato", "pumpkin", "mushroom"]);
  expect(ammoOf("crossbow")).toEqual(["carrot"]);
  expect(ammoOf("mortar")).toEqual(["tomato"]);
});

test("the Seed Shooter shows the very stocks it shares with the others, and no sum of them", () => {
  const byproducts = { carrot: 7, tomato: 0, pumpkin: 2, mushroom: 0 };

  expect(ammoIn("shooter", byproducts)).toEqual([{ crop: "carrot", count: 7 }, { crop: "pumpkin", count: 2 }]);
  expect(ammoIn("crossbow", byproducts)).toEqual([{ crop: "carrot", count: 7 }]);
  expect(ammoIn("mortar", byproducts)).toEqual([{ crop: "tomato", count: 0 }]);
  expect(ammoIn("shooter", { carrot: 0, tomato: 0, pumpkin: 0, mushroom: 0 })).toEqual([{ crop: "carrot", count: 0 }]);
});

test("labels say the level, the ammo and how much is left", () => {
  const view = viewWith({ weapons: { crossbow: 2, mortar: 0 }, byproducts: { carrot: 7, tomato: 1, pumpkin: 2, mushroom: 0 }, walls: 1, structures: [aStructure()] });

  expect(labelFor("crossbow", view)).toBe("Carrot Crossbow, level 2. Shoots carrot tops, 7 left");
  expect(labelFor("shooter", view)).toBe("Seed Shooter. Shoots any ammo: carrot tops 7, tomato vines 1, pumpkin seeds 2");
  expect(labelFor("wall", view)).toBe("Pumpkin Wall, 1 to place");
});
