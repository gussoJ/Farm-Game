import { describe, expect, test } from "vitest";
import { viewOf } from "../../../shared/snapshot";
import { type Farm, NO_CROPS, NO_OUTFIT } from "../../../shared/state";
import { testWorld } from "../../../shared/testWorld";
import { CROSSBOW, GLUE_TRAP, SHELL_WALL } from "../../../shared/tuning";
import { benchCards, gadgetCards, showsBench } from "./bench";

const cards = (farm: Partial<Farm> = {}) => benchCards(viewOf(testWorld({ farm }), 0));

describe("the workbench", () => {
  test("says what each thing costs, what is in store, and whether it can be made", () => {
    const [crossbow, mortar, blunderbuss, wall] = cards({ crops: { ...NO_CROPS, carrot: 9, tomato: 1 }, walls: 2 });

    expect(crossbow).toMatchObject({ recipe: "crossbow", have: "New", possible: true, needs: [{ crop: "carrot", count: 4, have: 9 }] });
    expect(mortar).toMatchObject({ possible: false, needs: [{ crop: "tomato", count: 4, have: 1 }] });
    expect(blunderbuss).toMatchObject({ recipe: "blunderbuss", have: "New", possible: false });
    expect(wall).toMatchObject({ have: "2 to place", possible: false });
  });

  test("says how many walls one pumpkin gives", () => {
    const wall = cards().find(({ recipe }) => recipe === "wall");

    expect(wall?.gain).toBe("3 walls from one pumpkin. Slugs have to chew through them. Crows fly over. The more walls a farm has, the fewer a pumpkin makes.");
    expect(wall?.needs).toEqual([{ crop: "pumpkin", count: 1, have: 0 }]);
  });

  test("says what the next walls cost a farm that has many, standing or to place", () => {
    const wallOf = (walls: number) => cards({ walls }).find(({ recipe }) => recipe === "wall");

    expect(wallOf(60)).toMatchObject({ gain: "2 walls from one pumpkin. Slugs have to chew through them. Crows fly over. The more walls a farm has, the fewer a pumpkin makes.", better: "2 walls from one pumpkin", needs: [{ crop: "pumpkin", count: 1, have: 0 }] });
    expect(wallOf(120)?.gain).toBe("1 wall from one pumpkin. Slugs have to chew through them. Crows fly over. The more walls a farm has, the fewer a pumpkin makes.");
    expect(wallOf(180)).toMatchObject({ gain: "1 wall from 2 pumpkins. Slugs have to chew through them. Crows fly over. The more walls a farm has, the fewer a pumpkin makes.", needs: [{ crop: "pumpkin", count: 2, have: 0 }] });
  });

  test("names the ammo of a new weapon", () => {
    const [crossbow, mortar, blunderbuss] = cards();

    expect(crossbow?.gain).toContain("Shoots carrot tops");
    expect(mortar?.gain).toContain("Shoots tomato vines");
    expect(blunderbuss?.gain).toContain("Shoots pumpkin seeds");
  });

  test("compares a weapon with its next level in plain words", () => {
    const [crossbow, mortar] = cards({ weapons: { crossbow: 1, mortar: 1, blunderbuss: 0 } });

    expect(crossbow).toMatchObject({ have: "Level 1", gain: "Level 2: a shot every 0.55 s instead of 0.65, 11 damage instead of 9 and one of its two specials, free." });
    expect(mortar?.gain).toBe("Level 2: a shot every 1.2 s instead of 1.4, 14.5 damage instead of 12, a wider burst, 4 seconds of slowing instead of 3 and one of its two specials, free.");
  });

  test("says in a few words, always in sight, what the next level makes better, and nothing where there is no next level", () => {
    const [crossbow, mortar, blunderbuss, wall] = cards({ weapons: { crossbow: 1, mortar: 3, blunderbuss: 0 } });

    expect(crossbow?.better).toBe("Level 2 reloads faster and hits harder");
    expect([mortar?.better, blunderbuss?.better, wall?.better]).toEqual(["", "", "3 walls from one pumpkin"]);
  });

  test("promises no free special to a player who has bought one of the two already", () => {
    const [crossbow] = cards({ weapons: { crossbow: 1, mortar: 0, blunderbuss: 0 }, outfit: { ...NO_OUTFIT, blueprints: ["barbed"] } });

    expect(crossbow?.gain).toBe("Level 2: a shot every 0.55 s instead of 0.65 and 11 damage instead of 9.");
  });

  test("says what a level changes even when its damage does not rise", () => {
    const [, , second] = cards({ weapons: { crossbow: 0, mortar: 0, blunderbuss: 1 } });
    const [crossbow, mortar, third] = cards({ weapons: { crossbow: 2, mortar: 2, blunderbuss: 2 } });

    expect(second?.gain).toBe("Level 2: a shot every 0.95 s instead of 1.1, 9 seeds instead of 7 and one of its two specials, free.");
    expect(third?.gain).toBe("Level 3: a shot every 0.9 s instead of 0.95 and a hit within 2 m staggers.");
    expect(crossbow?.gain).toContain("and a killing bolt flies on.");
    expect(mortar?.gain).toContain("and slowing pulp where it bursts.");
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

describe("glue traps and shell walls at the workbench", () => {
  const gadgets = (farm: Partial<Farm> = {}) => gadgetCards(viewOf(testWorld({ farm }), 0));
  const none = { slime: 0, feathers: 0, shell: 0 };

  test("stay off the bench until the farm has the material for them, or some in stock", () => {
    expect(gadgets({ materials: none })).toEqual([]);
    expect(gadgets({ materials: none, gadgets: { glueTrap: 1, shellWall: 0 } }).map(({ gadget }) => gadget)).toEqual(["glueTrap"]);
  });

  test("say what they take of what enemies left, what is in stock, and whether one can be made now", () => {
    const [glue, shell] = gadgets({ materials: { slime: GLUE_TRAP.cost.slime, feathers: 0, shell: 1 } });

    expect(glue).toEqual({ gadget: "glueTrap", have: "0 to place", needs: [{ material: "slime", count: GLUE_TRAP.cost.slime, have: GLUE_TRAP.cost.slime }], possible: true });
    expect(shell).toMatchObject({ gadget: "shellWall", possible: false, needs: [{ material: "shell", count: SHELL_WALL.cost.shell, have: 1 }] });
  });
});
