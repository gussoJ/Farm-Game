import { expect, test } from "vitest";
import { moveAll } from "./movement";
import { distance, newPlayer, type Player } from "./state";
import { playerIn, testWorld } from "./testWorld";
import { CONTACT_GAP, OBSTACLES, PLAYER_RADIUS } from "./tuning";

const apart = (one: Partial<Player>, two: Partial<Player>, seconds = 1) => moveAll(testWorld({ one, two }), seconds);

test("the two players start apart", () => {
  expect(distance(newPlayer(0, "One"), newPlayer(1, "Two"))).toBeGreaterThan(PLAYER_RADIUS * 4);
});

test("two players standing inside each other are pushed gently apart", () => {
  const after = apart({ x: 0, z: 0 }, { x: 0.1, z: 0 });
  const first = moveAll(testWorld({ one: { x: 0, z: 0 }, two: { x: 0.1, z: 0 } }), 0.05);

  expect(distance(playerIn(after, 0), playerIn(after, 1))).toBeGreaterThanOrEqual(PLAYER_RADIUS * 2 - 0.01);
  expect(distance(playerIn(first, 0), { x: 0, z: 0 })).toBeLessThan(0.2);
});

test("even on the very same spot", () => {
  const after = apart({ x: 0, z: 0 }, { x: 0, z: 0 });

  expect(distance(playerIn(after, 0), playerIn(after, 1))).toBeGreaterThanOrEqual(PLAYER_RADIUS * 2 - 0.01);
});

test("a downed player is never pushed, and nobody is pushed off them", () => {
  const after = apart({ x: 0, z: 0 }, { x: 0.1, z: 0, hp: 0 });

  expect(playerIn(after, 1)).toMatchObject({ x: 0.1, z: 0 });
  expect(playerIn(after, 0)).toMatchObject({ x: 0, z: 0 });
});

test("the push never goes into a solid", () => {
  const boulder = OBSTACLES.find(({ kind }) => kind === "boulder");
  if (!boulder) throw new Error("no boulder");
  // Where a player walking into it stops.
  const edge = boulder.x - boulder.halfWidth - PLAYER_RADIUS - CONTACT_GAP;

  const after = apart({ x: edge, z: boulder.z }, { x: edge - 0.1, z: boulder.z });

  expect(playerIn(after, 0).x).toBeLessThanOrEqual(edge + 1e-9);
});
