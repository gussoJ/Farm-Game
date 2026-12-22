import { describe, expect, test } from "vitest";
import { BLUNDERBUSS, CROSSBOW, MORTAR, SHOOTER, TICK_HZ } from "../../../shared/tuning";
import { arcHeight, pathAt, wantedHeight } from "./flight";

const step = 1 / TICK_HZ;

describe("pathAt", () => {
  test("starts one server step ahead, because the server has moved it already", () => {
    expect(pathAt("seed", SHOOTER.range, 0).along).toBeCloseTo(SHOOTER.speed * step);
  });

  test("a bolt is over exactly when the rules say", () => {
    const seconds = CROSSBOW.range / CROSSBOW.speed - step;

    expect(pathAt("bolt", CROSSBOW.range, seconds - 0.01).left).toBeGreaterThan(0);
    expect(pathAt("bolt", CROSSBOW.range, seconds).left).toBeCloseTo(0);
    expect(pathAt("bolt", CROSSBOW.range, seconds).along).toBeCloseTo(CROSSBOW.range);
  });

  test("a tomato takes equally long for every distance", () => {
    const near = pathAt("tomato", 2, MORTAR.flightSeconds - step);
    const far = pathAt("tomato", 10, MORTAR.flightSeconds - step);

    expect(near).toEqual({ along: expect.closeTo(2) as number, left: expect.closeTo(0) as number });
    expect(far.along).toBeCloseTo(10);
  });

  test("a tomato thrown at the player's own feet stays there", () => {
    expect(pathAt("tomato", 0, 0.3).along).toBe(0);
  });
});

describe("arcHeight", () => {
  test("leaves the barrel, rises, and comes down on the ground", () => {
    expect(arcHeight(0, 1.4, 6)).toBe(1.4);
    expect(arcHeight(0.5, 1.4, 6)).toBeGreaterThan(2.5);
    expect(arcHeight(1, 1.4, 6)).toBe(0);
  });
});

describe("wantedHeight", () => {
  const start = { x: 0, z: 0 };

  test("rises to a crow in the way", () => {
    expect(wantedHeight("seed", start, 0, 9, [{ x: 4, z: 0.3, height: 2.2 }])).toBeGreaterThan(2.2);
  });

  test("stays low when the crow is beside or behind the path", () => {
    const crows = [{ x: 4, z: 2, height: 2.2 }, { x: -3, z: 0, height: 2.2 }];

    expect(wantedHeight("seed", start, 0, 9, crows)).toBeLessThan(1);
  });

  test("meets the closest of two crows first", () => {
    const crows = [{ x: 5, z: 0, height: 2.2 }, { x: 2, z: 0, height: 0 }];

    expect(wantedHeight("bolt", start, 0, 9, crows)).toBeLessThan(0.6);
  });

  test("turret pellets ignore crows, as the rules do", () => {
    expect(wantedHeight("pellet", start, 0, 6, [{ x: 4, z: 0, height: 2.2 }])).toBeLessThan(1);
  });

  test("a bolt that hits nothing sinks into the ground at the end", () => {
    expect(wantedHeight("bolt", start, 0, 0, [])).toBeLessThan(0.2);
  });
});

test("a slug shot's ball flies at the blunderbuss's speed, where the rules have it", () => {
  const { along } = pathAt("slug", BLUNDERBUSS.range, 0.1);

  expect(along).toBeCloseTo(BLUNDERBUSS.speed * (0.1 + 1 / TICK_HZ));
});
