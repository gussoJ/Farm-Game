import { describe, expect, test } from "vitest";
import { pointTo } from "./partnerArrow";

test("no arrow while the partner is in view", () => {
  expect(pointTo({ x: 400, y: 300 }, 800, 600)).toBeNull();
});

test("points straight at a partner off to the right, from inside the window", () => {
  const pointer = pointTo({ x: 2000, y: 300 }, 800, 600);

  expect(pointer).toMatchObject({ y: 300, turn: 0 });
  expect(pointer?.x).toBeLessThan(800);
});

test.each([
  { x: -500, y: -900 },
  { x: 100, y: 5000 },
  { x: 9000, y: 601 },
])("always stays inside the window for a partner at $x, $y", (at) => {
  const pointer = pointTo(at, 800, 600);

  expect(pointer?.x).toBeGreaterThan(0);
  expect(pointer?.x).toBeLessThan(800);
  expect(pointer?.y).toBeGreaterThan(0);
  expect(pointer?.y).toBeLessThan(600);
});

describe("with signs on the screen", () => {
  const tray = { left: 250, top: 500, right: 550, bottom: 590 };

  test("slides toward the middle until no sign is in the way, still pointing the right way", () => {
    const pointer = pointTo({ x: 400, y: 2000 }, 800, 600, [tray]);

    expect(pointer?.turn).toBe(90);
    expect(pointer?.x).toBe(400);
    expect(pointer?.y).toBeLessThan(tray.top);
    expect(pointer?.y).toBeGreaterThan(400);
  });

  test("someone standing under a sign is not in view, so they get an arrow too", () => {
    expect(pointTo({ x: 400, y: 550 }, 800, 600, [tray])?.y).toBeLessThan(tray.top);
    expect(pointTo({ x: 400, y: 450 }, 800, 600, [tray])).toBeNull();
  });
});
