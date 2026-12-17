import { expect, test } from "vitest";
import { ownSpot } from "./ownMark";

const me = { slot: 0, x: 1, z: 2 } as const;

test("marks this player only while their partner is close", () => {
  expect(ownSpot({ self: 0, actors: [me, { slot: 1, x: 2, z: 2 }] })).toMatchObject({ x: 1, z: 2 });
  expect(ownSpot({ self: 0, actors: [me, { slot: 1, x: 8, z: 2 }] })).toBeNull();
  expect(ownSpot({ self: 0, actors: [me] })).toBeNull();
});
