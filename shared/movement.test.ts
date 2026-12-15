import { expect, test } from "vitest";
import { stepPlayer } from "./movement";
import { FARM_HALF_SIZE, PLAYER_SPEED } from "./tuning";

const origin = { slot: 0, x: 0, z: 0 } as const;

test("moves at player speed along one axis", () => {
  const moved = stepPlayer(origin, { x: 1, z: 0 }, 0.5);

  expect(moved.x).toBeCloseTo(PLAYER_SPEED * 0.5);
  expect(moved.z).toBe(0);
});

test("is no faster on the diagonal than along one axis", () => {
  const moved = stepPlayer(origin, { x: 1, z: -1 }, 1);

  expect(Math.hypot(moved.x, moved.z)).toBeCloseTo(PLAYER_SPEED);
});

test("stops at the edge of the farm", () => {
  const atEdge = { ...origin, x: FARM_HALF_SIZE };

  expect(stepPlayer(atEdge, { x: 1, z: 0 }, 1).x).toBe(FARM_HALF_SIZE);
});

test("returns the same object when nothing moved, so snapshots can skip it", () => {
  const atEdge = { ...origin, x: FARM_HALF_SIZE };

  expect(stepPlayer(origin, { x: 0, z: 0 }, 1)).toBe(origin);
  expect(stepPlayer(atEdge, { x: 1, z: 0 }, 1)).toBe(atEdge);
});
