import { describe, expect, test } from "vitest";
import { viewOf } from "../../shared/snapshot";
import type { Farm } from "../../shared/state";
import { testWorld } from "../../shared/testWorld";
import { nextTool, slotOf } from "./toolbelt";

const view = (farm: Partial<Farm> = {}) => viewOf(testWorld({ farm }), 0);

describe("the weapon key", () => {
  const armed = view({ weapons: { crossbow: 1, mortar: 2, blunderbuss: 0 }, byproducts: { carrot: 5, tomato: 5, pumpkin: 0, mushroom: 0 } });

  test("goes through every weapon the farm has made, and around again", () => {
    expect(nextTool("weapon", "shooter", "shooter", armed)).toBe("crossbow");
    expect(nextTool("weapon", "crossbow", "crossbow", armed)).toBe("mortar");
    expect(nextTool("weapon", "mortar", "mortar", armed)).toBe("shooter");
  });

  test("leaves out the ones nobody has made", () => {
    expect(nextTool("weapon", "shooter", "shooter", view({ weapons: { crossbow: 0, mortar: 1, blunderbuss: 0 }, byproducts: { carrot: 0, tomato: 1, pumpkin: 0, mushroom: 0 } }))).toBe("mortar");
    expect(nextTool("weapon", "shooter", "shooter", view())).toBe("shooter");
  });

  test("leaves out a crafted weapon with no ammunition left, since it cannot be held", () => {
    const dry = view({ weapons: { crossbow: 1, mortar: 2, blunderbuss: 0 }, byproducts: { carrot: 5, tomato: 0, pumpkin: 0, mushroom: 0 } });

    expect(nextTool("weapon", "crossbow", "crossbow", dry)).toBe("shooter");
    expect(nextTool("weapon", "seeds", "mortar", dry)).toBe("shooter");
  });

  test("comes back to the weapon held last, not to the first one", () => {
    expect(nextTool("weapon", "seeds", "mortar", armed)).toBe("mortar");
  });
});

describe("the build key", () => {
  test("offers only what is in stock", () => {
    const stocked = view({ walls: 2, tech: { bigCan: 0, quickStove: 0, sprinkler: 1, turret: 0 } });

    expect(nextTool("build", "can", null, stocked)).toBe("wall");
    expect(nextTool("build", "wall", "wall", stocked)).toBe("sprinkler");
    expect(nextTool("build", "can", "turret", stocked)).toBe("wall");
  });

  test("still works with everything already standing, because that is how things are picked up again", () => {
    const standing = { id: 1, kind: "wall", square: 3, hp: 100, cooldown: 0 } as const;

    expect(nextTool("build", "can", null, view({ structures: [standing] }))).toBe("wall");
  });

  test("holds glue traps and shell walls made at the workbench", () => {
    const kitted = view({ walls: 1, gadgets: { glueTrap: 1, shellWall: 2 } });

    expect(nextTool("build", "wall", "wall", kitted)).toBe("glueTrap");
    expect(nextTool("build", "glueTrap", "glueTrap", kitted)).toBe("shellWall");
    expect(slotOf("shellWall")).toBe("build");
  });

  test("does nothing on a farm with nothing to build", () => {
    expect(nextTool("build", "can", null, view())).toBeNull();
  });
});

test("every tool belongs to one key", () => {
  expect(["seeds", "can", "mortar", "turret"].map((tool) => slotOf(tool as Parameters<typeof slotOf>[0]))).toEqual(["seeds", "can", "weapon", "build"]);
});
