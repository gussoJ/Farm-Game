import { expect, test } from "vitest";
import { viewOf } from "../../../shared/snapshot";
import { aCrow, aSlug, testWorld } from "../../../shared/testWorld";
import { addPing, followPings, pingWords } from "./pings";

const view = viewOf(testWorld(), 0);
const pinged = { type: "pinged", slot: 1, kind: "stove", id: 0, x: 5, z: -8 } as const;

test("a ping says what it means", () => {
  expect(pingWords("enemy", false)).toBe("Help!");
  expect(pingWords("stove", false)).toBe("Stove!");
  expect(pingWords("place", false)).toBe("Over here");
});

test("whatever a downed player points at means help", () => {
  const down = viewOf(testWorld({ two: { hp: 0 } }), 0);

  expect(addPing([], pinged, down, 0)).toMatchObject([{ text: "Help!", danger: true }]);
  expect(addPing([], pinged, view, 0)).toMatchObject([{ text: "Stove!", danger: false }]);
});

test("a player's new ping takes the place of the last one, and leaves the partner's alone", () => {
  const one = addPing([], { ...pinged, slot: 0 }, view, 0);
  const pings = addPing(addPing(one, pinged, view, 0), { ...pinged, kind: "place", id: null }, view, 0);

  expect(pings.map(({ slot, text }) => [slot, text])).toEqual([[0, "Stove!"], [1, "Over here"]]);
});

test("a ping follows the enemy it points at, stays where that one was last seen, and ends", () => {
  const start = addPing([], { ...pinged, kind: "enemy", id: 2 }, view, 0);
  const seen = viewOf(testWorld({ farm: { slugs: [aSlug({ id: 1 })], crows: [aCrow({ id: 2, x: 3, z: 4 })] } }), 0);

  const following = followPings(start, seen, 100);
  expect(following).toMatchObject([{ x: 3, z: 4 }]);
  expect(followPings(following, view, 200)).toMatchObject([{ x: 3, z: 4 }]);
  expect(followPings(following, view, 60_000)).toEqual([]);
});
