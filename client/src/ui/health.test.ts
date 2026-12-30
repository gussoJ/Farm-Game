import { expect, test } from "vitest";
import { PLAYER_MAX_HP } from "../../../shared/tuning";
import { isLow, meterOf } from "./health";

test("a bar warns under three tenths of what its own player can have", () => {
  expect(isLow(29, PLAYER_MAX_HP)).toBe(true);
  expect(isLow(31, PLAYER_MAX_HP)).toBe(false);
  expect(isLow(38, 130)).toBe(true);
  expect(isLow(0, PLAYER_MAX_HP)).toBe(false);
});

test("a bar is as long as the most it can hold, and full at that and not before", () => {
  expect(meterOf(100, 100, 100)).toEqual({ long: 1, full: 1 });
  expect(meterOf(65, 130, 100)).toEqual({ long: 1.3, full: 0.5 });
  expect(meterOf(100, 120, 100).full).toBeCloseTo(0.833, 3);
});

test("a bar never runs out of its frame, whatever a late message says", () => {
  expect(meterOf(130, 100, 100)).toEqual({ long: 1, full: 1 });
  expect(meterOf(-3, 100, 100).full).toBe(0);
});
