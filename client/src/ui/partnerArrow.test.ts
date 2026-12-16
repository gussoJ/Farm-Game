import { expect, test } from "vitest";
import { edgePointer } from "./partnerArrow";

test("no arrow while the partner is in view", () => {
  expect(edgePointer({ x: 400, y: 300 }, 800, 600)).toBeNull();
});

test("points straight at a partner off to the right, from inside the window", () => {
  const pointer = edgePointer({ x: 2000, y: 300 }, 800, 600);

  expect(pointer).toMatchObject({ y: 300, turn: 0 });
  expect(pointer?.x).toBeLessThan(800);
});

test.each([
  { x: -500, y: -900 },
  { x: 100, y: 5000 },
  { x: 9000, y: 601 },
])("always stays inside the window for a partner at $x, $y", (at) => {
  const pointer = edgePointer(at, 800, 600);

  expect(pointer?.x).toBeGreaterThan(0);
  expect(pointer?.x).toBeLessThan(800);
  expect(pointer?.y).toBeGreaterThan(0);
  expect(pointer?.y).toBeLessThan(600);
});
