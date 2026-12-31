import { expect, test } from "vitest";
import { PLAYER_MAX_HP } from "../../../shared/tuning";
import { EMPTY_TREE } from "../../../shared/skills";
import { NO_OUTFIT } from "../../../shared/state";
import { isLow, meterOf, standsReady } from "./health";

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

test("Last stand still waits: at night, for the seat that has it, until a hit has used it up", () => {
  const has = { ...EMPTY_TREE, knacks: ["lastStand" as const] };
  const night = { phase: "night", outfit: NO_OUTFIT, skills: [has, EMPTY_TREE], stood: [] } as const;

  expect(standsReady(night, 0)).toBe(true);
  expect(standsReady({ ...night, stood: [1] }, 0)).toBe(true);
  expect(standsReady({ ...night, stood: [1, 0] }, 0)).toBe(false);
  expect(standsReady({ ...night, skills: [EMPTY_TREE, has] }, 0)).toBe(false);
  expect(standsReady({ ...night, phase: "day" }, 0)).toBe(false);
});

test("a server from before Last stand tells nothing of it, and nothing is shown", () => {
  const has = { ...EMPTY_TREE, knacks: ["lastStand" as const] };

  expect(standsReady({ phase: "night", outfit: NO_OUTFIT, skills: [has, EMPTY_TREE] }, 0)).toBe(false);
});
