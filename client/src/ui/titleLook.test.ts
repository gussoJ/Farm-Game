import { expect, test } from "vitest";
import { DEFAULT_LOOKS, type Look, looksAlike } from "../../../shared/looks";
import { titleLooks } from "./titleLook";

test("before anybody chose, the title shows today's two farmers, the player's own in front", () => {
  expect(titleLooks(undefined, 0)).toEqual({ 0: DEFAULT_LOOKS[0], 1: DEFAULT_LOOKS[1] });
  expect(titleLooks(undefined, 1)).toEqual({ 0: DEFAULT_LOOKS[1], 1: DEFAULT_LOOKS[0] });
});

test("the player's own farmer wears the look the browser kept", () => {
  const suit: Look = [0, 7, 7, 7, 4, 3, 1, 9, 0];

  expect(titleLooks(suit, 0)).toEqual({ 0: suit, 1: DEFAULT_LOOKS[1] });
  expect(titleLooks("nonsense", 0)[0]).toEqual(DEFAULT_LOOKS[0]);
});

test("a rare thing shows on the title only for a farm where this player found it", () => {
  const horned: Look = [0, 7, 7, 7, 4, 3, 1, 9, 1];

  expect(titleLooks(horned, 0, ["unicornHorn"])[0]).toEqual(horned);
  expect(titleLooks(horned, 0)[0]).toEqual([0, 7, 7, 7, 4, 3, 1, 9, 0]);
});

test("the farmer beside them never looks like them", () => {
  for (const seat of [0, 1] as const) {
    for (const kept of [DEFAULT_LOOKS[0], DEFAULT_LOOKS[1]]) {
      const looks = titleLooks(kept, seat);
      expect(looksAlike(looks[0], looks[1])).toBe(false);
    }
  }
});
