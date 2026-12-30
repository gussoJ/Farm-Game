import { expect, test } from "vitest";
import { DEFAULT_LOOKS } from "../../../shared/looks";
import { ownSpot } from "./ownMark";

const me = { slot: 0, x: 1, z: 2, look: DEFAULT_LOOKS[0] } as const;
const partner = { slot: 1, x: 8, z: 2, look: DEFAULT_LOOKS[1] } as const;

test("marks this player only while their partner is close", () => {
  expect(ownSpot({ self: 0, actors: [me, { ...partner, x: 2 }] })).toMatchObject({ x: 1, z: 2 });
  expect(ownSpot({ self: 0, actors: [me, partner] })).toBeNull();
  expect(ownSpot({ self: 0, actors: [me] })).toBeNull();
});

test("marks this player all the time while both look the same from above", () => {
  const twin = { ...partner, look: me.look };

  expect(ownSpot({ self: 0, actors: [me, twin] })).toMatchObject({ x: 1, z: 2 });
  expect(ownSpot({ self: 1, actors: [me, twin] })).toMatchObject({ x: 8, z: 2 });
  // Nobody to be mixed up with.
  expect(ownSpot({ self: 1, actors: [twin] })).toBeNull();
});
