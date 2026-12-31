import { expect, test } from "vitest";
import { forOlder } from "./older";
import type { Find, GameEvent } from "./state";

const PING: GameEvent = { type: "pinged", slot: 0, kind: "place", id: null, x: 1, z: 1 };
const NEW: readonly GameEvent[] = [
  { type: "swung", slot: 1, angle: 0, x: 1, z: 1 },
  { type: "rareDropped", drop: "wobbler", x: 1, z: 1 },
  { type: "rareFound", slot: 1, drop: "wobbler", level: 1, left: false, x: 1, z: 1 },
  { type: "rareFound", slot: 0, drop: "ribbonCrate", thing: "chickenSuit", left: true, x: 1, z: 1 },
];
const BRANCH: Find = { id: 1, kind: "branch", crop: "carrot", x: 2, z: 2 };
const DROPS: readonly Find[] = [{ ...BRANCH, id: 2, kind: "wobbler" }, { ...BRANCH, id: 3, kind: "ribbonCrate" }];

test("a client from before phase 16 is told of no event it has no sound for, and of every other in its order", () => {
  const told = forOlder({ tick: 4, events: [NEW[0], PING, ...NEW.slice(1), PING].flatMap((each) => each ?? []) });

  expect(told.events).toEqual([PING, PING]);
  expect(told.tick).toBe(4);
});

test("nor of a drop, which it would draw as a seedling: not in a snapshot and not in the welcome", () => {
  expect(forOlder({ tick: 4, finds: [...DROPS, BRANCH], findsGone: [3] })).toEqual({ tick: 4, finds: [BRANCH], findsGone: [3] });
  expect(forOlder({ finds: DROPS }).finds).toEqual([]);
});

test("what holds nothing new goes out as it is, the very same object", () => {
  const plain = { tick: 4, events: [PING], finds: [BRANCH] };
  const bare: { readonly tick: number; readonly events?: readonly GameEvent[] } = { tick: 5 };

  expect(forOlder(plain)).toBe(plain);
  expect(forOlder(bare)).toBe(bare);
});
