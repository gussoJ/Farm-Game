import { describe, expect, test } from "vitest";
import { squareCenter } from "../../shared/field";
import type { Structure } from "../../shared/state";
import { CROW } from "../../shared/tuning";
import { aimAt, type PointedAt, standingAt } from "./pointing";

/** Looks down at 50 degrees, like the game's camera: every meter up lands 0.84 meters nearer to it. */
const over = (x: number, z: number, height: number): PointedAt => (level) => ({ x, z: z + (level - height) * 0.84 });
const square = 5 * 16 + 4;
const center = squareCenter(square);
const standing = (kind: Structure["kind"]): Structure => ({ id: 1, kind, square, hp: 100, cooldown: 0 });

describe("aiming", () => {
  const crow = { x: 3, z: -4, height: CROW.markHeight };

  test.each([
    ["the body of a flying crow", crow, crow.height + 1.2],
    ["the shadow of a flying crow", crow, 0],
    ["a crow at its meal", { ...crow, height: 0 }, 0.8],
  ])("pointing at %s aims at the spot below it", (_, bird, level) => {
    const aim = aimAt(over(bird.x, bird.z, level), [bird]);

    expect(Math.hypot((aim?.x ?? 99) - bird.x, (aim?.z ?? 99) - bird.z)).toBeLessThan(0.1);
  });

  test("pointing at a crow circling out of reach aims at the ground under the pointer, where the shot really goes", () => {
    const pointed = over(crow.x, crow.z, CROW.height + 0.5);

    expect(aimAt(pointed, [{ ...crow, height: CROW.height }])).toEqual(pointed(0));
  });

  test("pointing a little ahead of a crow keeps the lead", () => {
    const aim = aimAt(over(crow.x + 0.8, crow.z, crow.height + 1.2), [crow]);

    expect(aim?.x).toBeCloseTo(crow.x + 0.8);
    expect(aim?.z).toBeCloseTo(crow.z, 0);
  });

  test.each([
    ["no crows", []],
    ["a crow far away", [{ ...crow, x: -6 }]],
  ])("with %s it aims at the ground under the pointer", (_, crows) => {
    const pointed = over(crow.x, crow.z, crow.height);

    expect(aimAt(pointed, crows)).toEqual(pointed(0));
  });

  test("a pointer off the farm aims nowhere", () => {
    expect(aimAt(() => null, [crow])).toBeNull();
  });
});

describe("pointing at what stands on the farm", () => {
  test.each([
    ["a turret's hat", standing("turret"), over(center.x, center.z, 1.6)],
    ["a turret's foot", standing("turret"), over(center.x, center.z, 0)],
    ["the top of a wall", standing("wall"), over(center.x, center.z, 0.7)],
    ["a sprinkler's head", standing("sprinkler"), over(center.x - 0.57, center.z - 0.57, 1)],
  ])("finds %s", (_, structure, pointed) => {
    expect(standingAt(pointed, [structure])).toBe(square);
  });

  test("finds nothing on open ground", () => {
    expect(standingAt(over(center.x + 1.5, center.z, 0), [standing("turret")])).toBeNull();
  });
});
