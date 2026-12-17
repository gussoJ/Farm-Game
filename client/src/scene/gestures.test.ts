import { describe, expect, test } from "vitest";
import { stepShare, weightsFor } from "./gestures";

const look = { pace: 1, rise: 0.16, fall: 0.2 };
const frame = 1 / 60;

/** The share of the arms that gestures have, seen from the rest of the body, which weighs 1. */
const shareOf = (weights: readonly number[]) => {
  const sum = weights.reduce((all, weight) => all + weight, 0);
  return sum / (1 + sum);
};

describe("a gesture's share of the arms", () => {
  test("rises and falls in small steps, and ends at nothing", () => {
    let share = 0;
    const shares = Array.from({ length: 60 }, (_, index) => (share = stepShare(share, index > 30, frame, look)));
    const seen = [0, ...shares.map((each) => shareOf(weightsFor([each])))];

    const steps = seen.slice(1).map((each, index) => Math.abs(each - (seen[index] ?? 0)));

    expect(Math.max(...seen)).toBeCloseTo(0.9);
    expect(seen.at(-1)).toBe(0);
    expect(Math.max(...steps)).toBeLessThan(0.16);
  });

  test("two at once never take more than one would", () => {
    expect(shareOf(weightsFor([1, 1]))).toBeCloseTo(0.9);
  });
});
