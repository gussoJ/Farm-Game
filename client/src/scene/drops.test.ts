import { Vector3 } from "three";
import { expect, test } from "vitest";
import { dropSpot } from "./drops";

test("a drop jumps up where the enemy fell, then ends in the hands, smaller", () => {
  const from = new Vector3(0, 0.3, 0);
  const to = new Vector3(4, 1, 2);
  const at = new Vector3();

  dropSpot(from, to, 0, at);
  expect(at.distanceTo(from)).toBeLessThan(1e-6);
  const shown = dropSpot(from, to, 0.5, at);
  expect(at.y).toBeGreaterThan(1);
  expect(at.x).toBeCloseTo(0);
  const end = dropSpot(from, to, 10, at);
  expect(at.distanceTo(to)).toBeLessThan(1e-6);
  expect(end).toBeLessThan(shown);
});
