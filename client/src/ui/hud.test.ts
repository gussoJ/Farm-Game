import { expect, test } from "vitest";
import { DAY_SECONDS, NIGHT_SECONDS } from "../../../shared/tuning";
import { clockText, cycleProgress } from "./hud";

test("the sun starts at one end of the arc and the night finishes at the other", () => {
  expect(cycleProgress("morning", 0)).toBe(0);
  expect(cycleProgress("day", DAY_SECONDS)).toBe(0);
  expect(cycleProgress("night", 0)).toBe(1);
});

test("it only ever moves forward, through every phase change", () => {
  expect(cycleProgress("day", 0)).toBeLessThanOrEqual(cycleProgress("dusk", 45));
  expect(cycleProgress("dusk", 0)).toBeLessThanOrEqual(cycleProgress("night", NIGHT_SECONDS));
});

test("the clock counts whole seconds and reaches 0:00 only at the end", () => {
  expect(clockText(65)).toBe("1:05");
  expect(clockText(0.2)).toBe("0:01");
  expect(clockText(0)).toBe("0:00");
});
