import { expect, test } from "vitest";
import { countToward, isPurseNeeded } from "./purse";

test("money counts up over many frames and lands exactly on the amount", () => {
  let shown = 30;
  const seen = [shown];
  for (let frame = 0; frame < 120; frame += 1) {
    shown = countToward(shown, 72, 1 / 60);
    seen.push(shown);
  }
  expect(shown).toBe(72);
  expect(seen.every((value, index) => index === 0 || value >= (seen[index - 1] ?? 0))).toBe(true);
  expect(seen.filter((value) => value > 30 && value < 72).length).toBeGreaterThan(10);
});

test("it counts down the same way after spending, and never passes the amount", () => {
  let shown = 100;
  for (let frame = 0; frame < 120; frame += 1) {
    shown = countToward(shown, 4, 1 / 60);
    expect(shown).toBeGreaterThanOrEqual(4);
  }
  expect(shown).toBe(4);
});

test("a long gap between frames does not overshoot", () => {
  expect(countToward(0, 10, 60)).toBe(10);
});

test("money and crops are put away at night, except where crops can be spent", () => {
  expect(isPurseNeeded("dusk", false)).toBe(true);
  expect(isPurseNeeded("night", false)).toBe(false);
  expect(isPurseNeeded("night", true)).toBe(true);
});
