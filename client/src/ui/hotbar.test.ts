import { describe, expect, test } from "vitest";
import { viewOf } from "../../../shared/snapshot";
import type { Farm } from "../../../shared/state";
import { aStructure, testWorld } from "../../../shared/testWorld";
import { ammoIn, ammoOf, labelFor, slotView } from "./hotbar";

const tech = { bigCan: 0, quickStove: 0, sprinkler: 0, turret: 0 };
const viewWith = (farm: Partial<Farm> = {}) => viewOf(testWorld({ farm }), 0);

describe("what a key shows", () => {
  const armed = viewWith({ weapons: { crossbow: 1, mortar: 1, blunderbuss: 0 }, byproducts: { carrot: 3, tomato: 3, pumpkin: 0, mushroom: 0 } });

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

  test("leaves out a crafted weapon that has run dry", () => {
    const dry = viewWith({ weapons: { crossbow: 1, mortar: 1, blunderbuss: 0 }, byproducts: { carrot: 3, tomato: 0, pumpkin: 0, mushroom: 0 } });

    expect(slotView("weapon", "shooter", null, dry)).toEqual({ shown: "shooter", others: ["crossbow"] });
  });

  test("is nothing while there is nothing to build", () => {
    expect(slotView("build", "seeds", null, viewWith())).toEqual({ shown: null, others: [] });
    expect(slotView("build", "seeds", null, viewWith({ walls: 2, tech: { ...tech, turret: 1 } }))).toEqual({ shown: "wall", others: ["turret"] });
  });
});

test("each weapon names its own ammo, and the Seed Shooter needs none", () => {
  expect(ammoOf("shooter")).toEqual([]);
  expect(ammoOf("blunderbuss")).toEqual(["pumpkin"]);
  expect(ammoOf("crossbow")).toEqual(["carrot"]);
  expect(ammoOf("mortar")).toEqual(["tomato"]);
});

test("each weapon shows its own stock, and the Seed Shooter none", () => {
  const byproducts = { carrot: 7, tomato: 0, pumpkin: 2, mushroom: 0 };

  expect(ammoIn("shooter", byproducts)).toEqual([]);
  expect(ammoIn("crossbow", byproducts)).toEqual([{ crop: "carrot", count: 7 }]);
  expect(ammoIn("mortar", byproducts)).toEqual([{ crop: "tomato", count: 0 }]);
});

test("the Pink Wobbler comes after the weapons a pair makes, and has no ammunition to show or to name", () => {
  const view = viewWith({ weapons: { crossbow: 0, mortar: 0, blunderbuss: 0, wobbler: 2 }, byproducts: { carrot: 7, tomato: 1, pumpkin: 2, mushroom: 0 } });

  expect(slotView("weapon", "shooter", null, view)).toEqual({ shown: "shooter", others: ["wobbler"] });
  expect(ammoOf("wobbler")).toEqual([]);
  expect(ammoIn("wobbler", view.byproducts)).toEqual([]);
  expect(labelFor("wobbler", view)).toBe("Pink Wobbler, level 2. Hits everything close in front");
});

test("labels say the level, the ammo and how much is left", () => {
  const view = viewWith({ weapons: { crossbow: 2, mortar: 0, blunderbuss: 0 }, byproducts: { carrot: 7, tomato: 1, pumpkin: 2, mushroom: 0 }, walls: 1, structures: [aStructure()] });

  expect(labelFor("crossbow", view)).toBe("Carrot Crossbow, level 2. Shoots carrot tops, 7 left");
  expect(labelFor("shooter", view)).toBe("Seed Shooter. Never runs out");
  expect(labelFor("wall", view)).toBe("Pumpkin Wall, 1 to place");
});
