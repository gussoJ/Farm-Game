import { describe, expect, test } from "vitest";
import { squareAt, squareCenter } from "../../shared/field";
import { EMPTY_TREE } from "../../shared/skills";
import { viewOf } from "../../shared/snapshot";
import { type Farm, NO_CROPS, NO_LAND, NO_OUTFIT, type Outfit } from "../../shared/state";
import { aMole, aSlug, aStructure, bareFarm, playerIn, testWorld, treeIn, treeWith } from "../../shared/testWorld";
import { tileCenter } from "../../shared/world";
import { BARN, CLEARING, COMPOST, COMPOST_HEAP, FINDS, FINISH, GEAR_EFFECTS, LAND, REVIVE_SECONDS, WALL, WELL, WORKBENCH } from "../../shared/tuning";
import { LAND_BRINGS } from "./ui/does";
import { isAtBoard, promptFor } from "./prompts";

const square = squareAt({ x: -5.5, z: 8 }) ?? -1;
const nextToIt = { x: squareCenter(square).x + 1.5, z: squareCenter(square).z };

function atWall(hp: number, pumpkin: number, spot = nextToIt, own: Partial<Farm> = {}) {
  const world = testWorld({ farm: { phase: "night", structures: [aStructure({ square, hp })], byproducts: { ...NO_CROPS, carrot: 9, pumpkin } }, one: spot });
  return promptFor({ ...viewOf(world, 0), ...own }, playerIn(world, 0), null, "soup");
}

describe("next to a damaged wall", () => {
  test("says how many pumpkin seeds a full repair takes, and how many there are", () => {
    expect(atWall(WALL.hp - 3 * WALL.repairHp, 47)).toMatchObject({ text: "Mend the wall for 3 pumpkin seeds", left: 47, hold: true, usable: true });
    expect(atWall(WALL.hp - 1, 47)?.text).toBe("Mend the wall for 1 pumpkin seed");
  });

  test("counts what the player's own mends give: with Mender in full, 30 health takes 2 seeds and not 3", () => {
    const mender = { ...EMPTY_TREE, ranks: { ...EMPTY_TREE.ranks, mender: 4 } };

    expect(atWall(WALL.hp - 30, 47, nextToIt, { skills: [mender, EMPTY_TREE] })?.text).toBe("Mend the wall for 2 pumpkin seeds");
  });

  test("counts up to the wall's own most health, and a Runner's shorter mend", () => {
    const strong = { structures: [aStructure({ square, hp: 100, most: 130 })] };
    const world = testWorld({ farm: { phase: "night", ...strong, ...treeIn(0, treeWith({ agility: 8, craft: 8 }, ["mender"])), byproducts: { ...NO_CROPS, pumpkin: 9 } }, one: { ...nextToIt, repairing: { wall: 3, seconds: 0.175 } } });

    expect(promptFor(viewOf(world, 0), playerIn(world, 0), null, "soup")).toMatchObject({ text: "Mend the wall for 3 pumpkin seeds", progress: 0.5 });
  });

  test("says what is missing when there are none", () => {
    expect(atWall(WALL.hp - 1, 0)).toMatchObject({ text: "Mending the wall takes pumpkin seeds, and there are none left", usable: false });
  });

  test("says nothing about a whole wall, or one out of reach", () => {
    expect(atWall(WALL.hp, 0)).toBeNull();
    expect(atWall(WALL.hp - 1, 0, { x: 8, z: -2 })).toBeNull();
  });
});

describe("at the workbench", () => {
  test("says that one pumpkin makes three walls", () => {
    const world = testWorld({ farm: { crops: { ...NO_CROPS, pumpkin: 2 } }, one: { x: WORKBENCH.x, z: WORKBENCH.z + 1 } });

    expect(promptFor(viewOf(world, 0), playerIn(world, 0), null, "soup", "wall")).toMatchObject({ text: "Make 3 Pumpkin Walls for 1 pumpkin", usable: true });
  });

  test.each([
    [60, "Make 2 Pumpkin Walls for 1 pumpkin"],
    [120, "Make a Pumpkin Wall for 1 pumpkin"],
    [180, "Make a Pumpkin Wall for 2 pumpkins"],
  ])("says what the next walls cost a farm that has %i", (walls, text) => {
    const world = testWorld({ farm: { walls, crops: { ...NO_CROPS, pumpkin: 2 } }, one: { x: WORKBENCH.x, z: WORKBENCH.z + 1 } });

    expect(promptFor(viewOf(world, 0), playerIn(world, 0), null, "soup", "wall")).toMatchObject({ text, usable: true });
  });
});

describe("at the bell", () => {
  const atWell = (orderMet: boolean | null) => {
    const world = testWorld({ farm: { report: { ...bareFarm().report, orderMet } }, one: { x: WELL.x + 0.5, z: WELL.z } });
    return promptFor(viewOf(world, 0), playerIn(world, 0), null, "soup");
  };

  test("offers the ring at any time of day, as the vote for night", () => {
    expect(atWell(null)).toMatchObject({ text: "Ring: ready for night", usable: true });
    expect(atWell(true)?.text).toBe("Ring: ready for night");
  });
});

describe("at the compost heap", () => {
  const heap = { x: COMPOST_HEAP.x + 0.5, z: COMPOST_HEAP.z };
  const atHeap = (carrot: number, compost: number, farm: Partial<Farm> = {}) => {
    const world = testWorld({ farm: { phase: "day", byproducts: { ...NO_CROPS, carrot }, compost, ...farm }, one: heap });
    return promptFor(viewOf(world, 0), playerIn(world, 0), null, "soup");
  };
  const fight = { phase: "night", secondsLeft: 100, slugs: [aSlug({ x: heap.x + 2, z: heap.z })] } as const;

  test("says what goes in; how the heap works is on the notice board", () => {
    expect(atHeap(9, 2)).toMatchObject({ text: `Compost ${COMPOST.byproducts} carrot tops`, usable: true });
    expect(atHeap(1, 1)).toBeNull();
  });

  test("keeps quiet in a fight, where tops are ammunition", () => {
    expect(atHeap(9, 2, fight)).toBeNull();
  });
});

test("in a fight, a branch, a crate or a plant to pull up waits, while mushrooms that heal still show", () => {
  const near = (kind: "branch" | "mushrooms" | "crate") => {
    const world = testWorld({ farm: { phase: "night", secondsLeft: 100, slugs: [aSlug({ x: 5, z: 3 })], finds: [{ id: 1, kind, crop: "tomato", x: 3, z: 3 }] }, one: { x: 3.5, z: 3, hp: 90 } });
    return promptFor(viewOf(world, 0), playerIn(world, 0), null, "soup")?.text;
  };
  expect(near("mushrooms")).toBe(`Mushrooms, ${FINDS.heal} health`);
  expect(near("crate")).toBeUndefined();
  expect(near("branch")).toBeUndefined();
});

test("a find says what it is and what it gives", () => {
  const near = (kind: "branch" | "mushrooms" | "crate", hp = 100, pocket = 0) => {
    const world = testWorld({ farm: { phase: "day", pocket, finds: [{ id: 1, kind, crop: "tomato", x: 3, z: 3 }] }, one: { x: 3.5, z: 3, hp } });
    return promptFor(viewOf(world, 0), playerIn(world, 0), null, "soup")?.text;
  };
  expect(near("mushrooms", 99)).toBe(`Mushrooms, ${FINDS.heal} health`);
  expect(near("mushrooms")).toBe("Take the mushrooms along");
  expect(near("mushrooms", 100, 2)).toBe("You carry 2 mushrooms already");
  expect(near("crate")).toBe(`Lost crate, ${FINDS.crateSeeds} tomato seeds`);
  expect(near("branch")).toBe("Branch, mends a wall");
});

test("someone hurt with a mushroom in the pocket is told what E would do, in a fight too", () => {
  const world = testWorld({ farm: { phase: "night", secondsLeft: 100, pocket: 1, slugs: [aSlug({ x: 5, z: 3 })] }, one: { x: 0, z: 10, hp: 60 } });

  expect(promptFor(viewOf(world, 0), playerIn(world, 0), null, "soup")).toMatchObject({ text: `Eat a mushroom, ${FINDS.heal} health`, usable: true, hold: false });
});

describe("next to a downed partner", () => {
  const medic = { ...NO_OUTFIT, gear: ["medic" as const], worn: { boots: null, belt: "medic" as const } };
  const helping = (outfit: Outfit) => {
    const world = testWorld({ farm: { phase: "night", outfit }, one: { x: 0, z: -3 }, two: { x: 0.5, z: -3, hp: 0, revive: 0.4 } });
    return promptFor(viewOf(world, 0), playerIn(world, 0), null, "soup");
  };

  test("fills the ring over the time it really takes, quicker with the medic belt", () => {
    expect(helping(NO_OUTFIT)?.progress).toBeCloseTo(0.4 / REVIVE_SECONDS);
    expect(helping(medic)?.progress).toBeCloseTo(0.4 / GEAR_EFFECTS.medic.seconds);
  });
});

describe("in the barn's kitchen corner", () => {
  const north = { south: false, east: false, west: false, north: true };
  const carrots = { ...NO_CROPS, carrot: 4 };
  const inBarn = (farm: Parameters<typeof testWorld>[0] = {}) => {
    const world = testWorld({ ...farm, farm: { land: north, crops: carrots, ...farm.farm } });
    return { view: viewOf(world, 0), self: playerIn(world, 0) };
  };
  const atBoard = { x: BARN.board.x, z: BARN.board.z + 1 };
  const atStove = { x: BARN.stove.x, z: BARN.stove.z + 1 };

  test("the board offers its recipes and the sign stands at that board", () => {
    const { view, self } = inBarn({ one: atBoard });

    expect(isAtBoard(view, self)).toBe(true);
    expect(promptFor(view, self, null, "soup")).toMatchObject({ text: "Chop for Carrot Soup", hold: true, at: BARN.board });
  });

  test("is only a barn until the north grounds are bought", () => {
    const { view, self } = inBarn({ one: atBoard, farm: { land: bareFarm().land } });

    expect(isAtBoard(view, self)).toBe(false);
  });

  test("the stove's sign stands at the barn's stove, and says when it is busy", () => {
    const carrying = { ...atStove, carrying: { dish: "soup", cooked: false } } as const;
    const free = inBarn({ one: carrying });
    const busy = inBarn({ one: carrying, farm: { stoves: [null, null, { dish: "soup", seconds: 1 }] } });

    expect(promptFor(free.view, free.self, null, "soup")).toMatchObject({ text: "Put it on the stove", at: BARN.stove });
    expect(promptFor(busy.view, busy.self, null, "soup")).toMatchObject({ text: "The stove is busy", usable: false });
  });
});

test("clearing weeds is a hold whose ring fills as the rules count", () => {
  const tile = 72;
  const farm = { land: { south: false, east: true, west: false, north: false }, tiles: bareFarm().tiles.map((each, index) => (index === tile ? { ...each, overgrown: true } : each)) };
  const idle = testWorld({ farm, one: tileCenter(tile) });
  const held = testWorld({ farm: { ...farm, clearing: [{ slot: 0, tile, seconds: CLEARING.seconds / 2 }] }, one: tileCenter(tile) });

  expect(promptFor(viewOf(idle, 0), playerIn(idle, 0), null, "soup")).toMatchObject({ text: "Clear the weeds", hold: true, progress: 0, at: tileCenter(tile) });
  expect(promptFor(viewOf(held, 0), playerIn(held, 0), null, "soup")?.progress).toBe(0.5);
});

describe("at the sign of land for sale", () => {
  const atSign = (farm: Partial<Farm>) => {
    const world = testWorld({ farm, one: { x: LAND.south.sign.x, z: LAND.south.sign.z - 0.5 } });
    return promptFor(viewOf(world, 0), playerIn(world, 0), null, "soup");
  };

  test("says the price and what the land brings, and E held buys it", () => {
    expect(atSign({ money: LAND.south.price })).toMatchObject({
      text: `Buy the South Paddock for ${LAND.south.price}`,
      detail: LAND_BRINGS.south,
      hold: true,
      usable: true,
      land: "south",
      at: LAND.south.sign,
    });
  });

  test("is quiet when the price cannot be paid, or at dusk, and says nothing once the land is bought", () => {
    expect(atSign({ money: LAND.south.price - 1 })).toMatchObject({ text: `South Paddock for sale: ${LAND.south.price}`, usable: false });
    expect(atSign({ money: LAND.south.price - 1 })).not.toHaveProperty("land");
    expect(atSign({ money: LAND.south.price, phase: "dusk" })).toBeNull();
    expect(atSign({ money: LAND.south.price, land: { ...NO_LAND, south: true } })).toBeNull();
  });
});

test("on a mound, says what the boot does, on the mound itself", () => {
  const world = testWorld({ farm: { phase: "night", moles: [aMole({ x: 0.5 })] }, one: { x: 0, z: 0 } });

  expect(promptFor(viewOf(world, 0), playerIn(world, 0), null, "soup")).toMatchObject({ text: "Stomp it up", usable: true, hold: false, urgent: true, at: { x: 0.5, z: 0 } });
});

describe("next to a stunned pest", () => {
  const slugAt = (x: number) => {
    const world = testWorld({ farm: { phase: "night", slugs: [aSlug({ id: 7, x, z: 0, staggered: 1 })] }, one: { x: 0, z: 0 } });
    return promptFor(viewOf(world, 0), playerIn(world, 0), null, "soup");
  };

  test("the boot is offered on the pest itself, as something to do right now", () => {
    expect(slugAt(1.2)).toMatchObject({ text: "Kick", usable: true, hold: false, urgent: true, at: { x: 1.2, z: 0 } });
  });

  test("out of the boot's reach nothing is offered", () => {
    expect(slugAt(FINISH.reach + 0.5)).toBeNull();
  });
});
