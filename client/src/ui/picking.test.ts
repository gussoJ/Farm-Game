import { expect, test } from "vitest";
import type { GameEvent } from "../../../shared/state";
import { NO_PICKING, picked, pickWords } from "./picking";

const pick = (note: number, more: Partial<Extract<GameEvent, { type: "harvested" }>> = {}) =>
  ({ type: "harvested", slot: 0, tile: 3, crop: "carrot", quality: "normal", count: 1, extra: 0, note, surprise: null, ...more }) as const;

test("a streak of picks counts up, adds up its bonus, and starts again from the first pick of the next", () => {
  const streak = [pick(0), pick(1), pick(2, { extra: 1 }), pick(3, { count: 2, surprise: "twin" })].reduce((state, event) => picked(state, event, 0), NO_PICKING);
  expect(streak).toMatchObject({ count: 5, extra: 1, crop: "carrot", surprise: "twin" });
  expect(pickWords(streak)).toEqual({ count: "x5", bonus: "+1 carrot top", joy: "Twins!" });
  expect(picked(streak, pick(0), 0)).toMatchObject({ count: 1, extra: 0, surprise: null });
});

test("only one's own picks count, and a plain single pick says nothing more than its count", () => {
  expect(picked(NO_PICKING, { ...pick(0), slot: 1 }, 0)).toBe(NO_PICKING);
  expect(pickWords(picked(NO_PICKING, pick(0), 0))).toEqual({ count: "x1", bonus: "", joy: "" });
});
