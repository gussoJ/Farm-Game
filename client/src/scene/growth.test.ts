import { expect, test } from "vitest";
import { createGrowth } from "./growth";

const SLIM = { wide: 1, tall: 1 };
const BIG = { wide: 1.3, tall: 1.15 };

test("a farmer who just came already has the body of their tree", () => {
  const growth = createGrowth();

  expect(growth.step(BIG, 0, false)).toEqual(BIG);
});

test("a changed tree changes the body over half a second, without a jump", () => {
  const growth = createGrowth();
  growth.step(SLIM, 0, false);

  const widths = Array.from({ length: 10 }, () => growth.step(BIG, 0.05, false).wide);

  expect(widths[0]).toBeGreaterThan(1);
  expect(widths[0]).toBeLessThan(1.1);
  expect(widths.every((width, index) => width >= (widths[index - 1] ?? 1))).toBe(true);
  expect(widths[8]).toBeLessThan(1.3);
  expect(widths[9]).toBe(1.3);
});

test("a tree changed again on the way goes on from the body of that moment", () => {
  const growth = createGrowth();
  growth.step(SLIM, 0, false);
  const halfway = growth.step(BIG, 0.25, false);

  const next = growth.step(SLIM, 0.001, false);

  expect(next.wide).toBeCloseTo(halfway.wide, 2);
  expect(growth.step(SLIM, 0.5, false)).toEqual(SLIM);
});

test("with motion turned down the body changes at once", () => {
  const growth = createGrowth();
  growth.step(SLIM, 0, true);

  expect(growth.step(BIG, 0.016, true)).toEqual(BIG);
});

test("a farmer who was away comes back as they are now, and one without a tree keeps their body", () => {
  const growth = createGrowth();
  growth.step(SLIM, 0, false);
  growth.reset();

  expect(growth.step(BIG, 0.016, false)).toEqual(BIG);
  expect(growth.step(null, 0.016, false)).toEqual(BIG);
});
