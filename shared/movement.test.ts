import { expect, test } from "vitest";
import { movePlayers, walk } from "./movement";
import { newPlayer } from "./state";
import { FARM_HALF_SIZE, OBSTACLES, PLAYER_RADIUS, PLAYER_SPEED } from "./tuning";

const origin = { x: 0, z: 0 };

test("walks at player speed along one axis", () => {
  expect(walk(origin, { x: 1, z: 0 }, PLAYER_SPEED, 0.5)).toEqual({ x: PLAYER_SPEED * 0.5, z: 0 });
});

test("is no faster on the diagonal than along one axis", () => {
  const { x, z } = walk(origin, { x: 1, z: -1 }, PLAYER_SPEED, 1);

  expect(Math.hypot(x, z)).toBeCloseTo(PLAYER_SPEED);
});

test("stops at the edge of the farm", () => {
  expect(walk({ x: FARM_HALF_SIZE, z: 0 }, { x: 1, z: 0 }, PLAYER_SPEED, 1).x).toBe(FARM_HALF_SIZE);
});

test("slides along an obstacle instead of walking through it or sticking", () => {
  const [well] = OBSTACLES;
  const beside = { x: well.x - well.halfWidth - PLAYER_RADIUS - 0.01, z: well.z };

  const after = walk(beside, { x: 1, z: 1 }, PLAYER_SPEED, 0.05);

  expect(after.x).toBe(beside.x);
  expect(after.z).toBeGreaterThan(beside.z);
});

test("a player standing still is not touched, so snapshots can skip them", () => {
  const players = [newPlayer(0, "One")];

  expect(movePlayers(players, 1)).toBe(players);
});
