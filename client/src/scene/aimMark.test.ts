import { describe, expect, test } from "vitest";
import { MORTAR } from "../../../shared/tuning";
import { landingSpot } from "./aimMark";

const actor = { slot: 0, angle: 0, tool: "mortar", carrying: null, downed: false } as const;
const aiming = { self: 0, phase: "night", focus: { x: 1, z: 2 }, aim: { x: 5, z: 2 }, aimDistance: 0, actors: [actor], weapons: { mortar: 1 } } as const;

describe("landingSpot", () => {
  test("lies under the pointer, as wide as the splash", () => {
    expect(landingSpot(aiming)).toEqual({ x: 5, z: 2, size: MORTAR.levels[0].splash });
  });

  test("stops at the mortar's range", () => {
    expect(landingSpot({ ...aiming, aim: { x: 40, z: 2 } })?.x).toBe(1 + MORTAR.range);
  });

  test.each([
    ["another weapon", { actors: [{ ...actor, tool: "shooter" }] }],
    ["a downed player", { actors: [{ ...actor, downed: true }] }],
    ["full hands", { actors: [{ ...actor, carrying: { dish: "soup", cooked: true } }] }],
    ["only the partner holding one", { actors: [{ ...actor, slot: 1 }] }],
    ["a farm without a mortar", { weapons: { mortar: 0 } }],
  ] as const)("is not shown for %s", (_, change) => {
    expect(landingSpot({ ...aiming, ...change })).toBeNull();
  });
});
