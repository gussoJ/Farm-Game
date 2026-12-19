import { expect, test } from "vitest";
import { bittenNow } from "./field";

test("a crop shows what the slug on it has eaten, and grows whole again within a second once nobody eats it", () => {
  expect(bittenNow(0.2, 0.9, 0.016)).toBe(0.9);
  expect(bittenNow(0.9, 0.5, 0.016)).toBe(0.9);
  expect(bittenNow(0.9, null, 0.5)).toBeCloseTo(0.4);
  expect(bittenNow(0.9, null, 1)).toBe(0);
});
