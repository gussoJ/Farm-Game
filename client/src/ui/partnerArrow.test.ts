import { describe, expect, test } from "vitest";
import { edgeArrow, pointTo } from "./partnerArrow";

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

  test("slips along the edge instead when that is closer than going around a wide sign", () => {
    const pointer = pointTo({ x: 1000, y: 900 }, 800, 600, [{ ...tray, right: 640 }]);

    expect(pointer?.y).toBeGreaterThan(tray.top);
    expect(pointer?.x).toBeGreaterThan(640);
    expect(pointer?.turn).toBe(45);
  });

  test("keeps a marker with words on it clear of the signs by as much as it needs", () => {
    const pointer = pointTo({ x: 2000, y: 550 }, 800, 600, [{ left: 700, top: 300, right: 790, bottom: 400 }], 70);

    expect((pointer?.x ?? 0) <= 630 || (pointer?.y ?? 0) >= 470 || (pointer?.y ?? 0) <= 230).toBe(true);
  });

  test("someone standing under a sign is not in view, so they get an arrow too", () => {
    expect(pointTo({ x: 400, y: 550 }, 800, 600, [tray])?.y).toBeLessThan(tray.top);
    expect(pointTo({ x: 400, y: 450 }, 800, 600, [tray])).toBeNull();
  });

  test("room kept for a sign that is not up right now hides nobody, but no arrow goes there", () => {
    const empty = { ...tray, top: 440, reserved: true };

    expect(pointTo({ x: 400, y: 470 }, 800, 600, [empty])).toBeNull();
    expect(pointTo({ x: 400, y: 2000 }, 800, 600, [empty])?.y).toBeLessThan(empty.top);
  });
});

describe("an arrow that has to be noticed", () => {
  const clock = { left: 630, top: 16, right: 810, bottom: 114 };
  const tools = { left: 554, top: 682, right: 886, bottom: 794 };
  const signs = [clock, tools];
  const place = (x: number, y: number) => edgeArrow({ x, y }, 1440, 810, signs);

  test("sits at the window's edge, beside the clock and never below it", () => {
    const { x, y } = place(720, -300);

    expect(y).toBeLessThan(80);
    expect(x < clock.left - 40 || x > clock.right + 40).toBe(true);
  });

  test("sits at the bottom edge, beside the tools and never above them", () => {
    const { x, y } = place(700, 1200);

    expect(y).toBeGreaterThan(730);
    expect(x).toBeLessThan(tools.left - 40);
  });

  test("goes straight out to the side where nothing is in the way", () => {
    expect(place(-500, 405)).toMatchObject({ y: 405, turn: 180 });
  });

  test("points from where it sits, so one pushed aside still points at the thief", () => {
    const { x, y, turn } = place(720, -300);
    const reach = Math.hypot(720 - x, -300 - y);

    expect(x + Math.cos((turn * Math.PI) / 180) * reach).toBeCloseTo(720);
    expect(y + Math.sin((turn * Math.PI) / 180) * reach).toBeCloseTo(-300);
  });

  test("points at one hidden under the tools from beside them", () => {
    const { x, turn } = place(600, 740);

    expect(x).toBeLessThan(tools.left);
    expect(Math.abs(turn)).toBeLessThan(20);
  });
});
