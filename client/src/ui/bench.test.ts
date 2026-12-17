import { describe, expect, test } from "vitest";
import { viewOf } from "../../../shared/snapshot";
import { type Farm, NO_CROPS } from "../../../shared/state";
import { testWorld } from "../../../shared/testWorld";
import { CROSSBOW } from "../../../shared/tuning";
import { benchCards, showsBench } from "./bench";

const cards = (farm: Partial<Farm> = {}) => benchCards(viewOf(testWorld({ farm }), 0));

describe("the workbench", () => {
  test("says what each thing costs, what is in store, and whether it can be made", () => {
    const [crossbow, mortar, blunderbuss, wall] = cards({ crops: { ...NO_CROPS, carrot: 9, tomato: 1 }, walls: 2 });

    expect(crossbow).toMatchObject({ recipe: "crossbow", have: "New", possible: true, needs: [{ crop: "carrot", count: 4, have: 9 }] });
    expect(mortar).toMatchObject({ possible: false, needs: [{ crop: "tomato", count: 4, have: 1 }] });
    expect(blunderbuss).toMatchObject({ recipe: "blunderbuss", have: "New", possible: false });
    expect(wall).toMatchObject({ have: "2 to place", possible: false });
  });

  test("names the ammo of a new weapon", () => {
    const [crossbow, mortar, blunderbuss] = cards();

    expect(crossbow?.gain).toContain("Shoots carrot tops");
    expect(mortar?.gain).toContain("Shoots tomato vines");
    expect(blunderbuss?.gain).toContain("Shoots pumpkin seeds");
  });

  test("compares a weapon with its next level in plain words", () => {
    const [crossbow, mortar] = cards({ weapons: { crossbow: 1, mortar: 1, blunderbuss: 0 } });

    expect(crossbow).toMatchObject({ have: "Level 1", gain: "Level 2: 11 damage instead of 9 and faster shots." });
    expect(mortar?.gain).toBe("Level 2: 16 damage instead of 12, faster shots, a wider burst and 4 seconds of slowing instead of 3.");
  });

  test("marks a recipe that takes what the order still needs", () => {
    const order = { soup: 1, sauce: 0, pie: 0, stew: 0, skillet: 0, feast: 0 };
    const [crossbow, mortar] = cards({ order, crops: { carrot: 4, tomato: 4, pumpkin: 0, mushroom: 0 } });

    expect(crossbow).toMatchObject({ possible: true, warning: "Order needs 2" });
    expect(mortar).toMatchObject({ possible: true, warning: null });
  });

  test("has no price for a weapon that is as good as it gets", () => {
    const [crossbow] = cards({ weapons: { crossbow: CROSSBOW.levels.length, mortar: 0, blunderbuss: 0 }, crops: { ...NO_CROPS, carrot: 99 } });

    expect(crossbow).toMatchObject({ have: "Level 3", needs: null, possible: false, gain: "As good as it gets." });
  });
});

test("the bench takes the hotbar's place by day and at dusk, but never hides the ammo at night", () => {
  expect(showsBench("dusk", "wall")).toBe(true);
  expect(showsBench("day", null)).toBe(false);
  expect(showsBench("night", "wall")).toBe(false);
});
