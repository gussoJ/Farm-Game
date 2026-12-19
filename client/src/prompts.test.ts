import { describe, expect, test } from "vitest";
import { squareAt, squareCenter } from "../../shared/field";
import { viewOf } from "../../shared/snapshot";
import { type Farm, NO_CROPS } from "../../shared/state";
import { aSlug, aStructure, bareFarm, playerIn, testWorld } from "../../shared/testWorld";
import { COMPOST, COMPOST_HEAP, FINDS, WALL, WELL } from "../../shared/tuning";
import { promptFor } from "./prompts";

const square = squareAt({ x: -5.5, z: 8 }) ?? -1;
const nextToIt = { x: squareCenter(square).x + 1.5, z: squareCenter(square).z };

function atWall(hp: number, pumpkin: number, spot = nextToIt) {
  const world = testWorld({ farm: { phase: "night", structures: [aStructure({ square, hp })], byproducts: { ...NO_CROPS, carrot: 9, pumpkin } }, one: spot });
  return promptFor(viewOf(world, 0), playerIn(world, 0), null, "soup");
}

describe("next to a damaged wall", () => {
  test("says how many pumpkin seeds a full repair takes, and how many there are", () => {
    expect(atWall(WALL.hp - 3 * WALL.repairHp, 47)).toMatchObject({ text: "Mend the wall for 3 pumpkin seeds", left: 47, hold: true, usable: true });
    expect(atWall(WALL.hp - 1, 47)?.text).toBe("Mend the wall for 1 pumpkin seed");
  });

  test("says what is missing when there are none", () => {
    expect(atWall(WALL.hp - 1, 0)).toMatchObject({ text: "Mending the wall takes pumpkin seeds, and there are none left", usable: false });
  });

  test("says nothing about a whole wall, or one out of reach", () => {
    expect(atWall(WALL.hp, 0)).toBeNull();
    expect(atWall(WALL.hp - 1, 0, { x: 8, z: -2 })).toBeNull();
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

  test("says what goes in, and how many baskets are ready", () => {
    expect(atHeap(9, 2)).toMatchObject({ text: `Compost ${COMPOST.byproducts} carrot tops. 2 baskets ready`, usable: true });
  });

  test("says what it takes when there is too little", () => {
    expect(atHeap(1, 1)).toMatchObject({ text: `Compost takes ${COMPOST.byproducts} tops, vines or seeds of one kind. 1 basket ready`, usable: false });
  });

  test("keeps quiet in a fight, where tops are ammunition, and says nothing to explain itself at night", () => {
    expect(atHeap(9, 2, fight)).toBeNull();
    expect(atHeap(1, 1, { phase: "night", secondsLeft: 100 })).toBeNull();
  });
});

test("in a fight, a branch, a crate or a plant to pull up waits, while mushrooms that heal still show", () => {
  const near = (kind: "branch" | "mushrooms" | "crate") => {
    const world = testWorld({ farm: { phase: "night", secondsLeft: 100, slugs: [aSlug({ x: 5, z: 3 })], finds: [{ id: 1, kind, crop: "tomato", x: 3, z: 3 }] }, one: { x: 3.5, z: 3 } });
    return promptFor(viewOf(world, 0), playerIn(world, 0), null, "soup")?.text;
  };
  expect(near("mushrooms")).toBe(`Mushrooms, ${FINDS.heal} health`);
  expect(near("crate")).toBeUndefined();
  expect(near("branch")).toBeUndefined();
});

test("a find says what it is and what it gives", () => {
  const near = (kind: "branch" | "mushrooms" | "crate") => {
    const world = testWorld({ farm: { phase: "day", finds: [{ id: 1, kind, crop: "tomato", x: 3, z: 3 }] }, one: { x: 3.5, z: 3 } });
    return promptFor(viewOf(world, 0), playerIn(world, 0), null, "soup")?.text;
  };
  expect(near("mushrooms")).toBe(`Mushrooms, ${FINDS.heal} health`);
  expect(near("crate")).toBe(`Lost crate, ${FINDS.crateSeeds} tomato seeds`);
  expect(near("branch")).toBe("Branch, mends a wall");
});
