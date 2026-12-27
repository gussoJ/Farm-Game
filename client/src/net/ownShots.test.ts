import { expect, test } from "vitest";
import type { GameEvent } from "../../../shared/state";
import { SHOOTER, SLUG } from "../../../shared/tuning";
import { createOwnShots } from "./ownShots";

const FRAME_MS = 1000 / 60;
const seed = (distance: number = SHOOTER.range): Extract<GameEvent, { type: "shot" }> => ({ type: "shot", slot: 0, weapon: "shooter", x: 0, z: 0, angle: 0, distance });

test("a seed stops on the first enemy it reaches on screen, right at its edge, and only once", () => {
  const shots = createOwnShots();
  shots.add(seed(), 0, SHOOTER.range);
  const enemies = [{ id: 1, x: 4, z: 0.2, radius: SLUG.radius }, { id: 2, x: 6, z: 0, radius: SLUG.radius }];

  const impacts = [];
  for (let now = 0; now < 1000; now += FRAME_MS) impacts.push(...shots.frame(now, enemies));

  expect(impacts).toHaveLength(1);
  expect(impacts[0]?.id).toBe(1);
  expect(impacts[0]?.x).toBeGreaterThan(4 - SLUG.radius - 0.01);
  expect(impacts[0]?.x).toBeLessThan(4);
});

test("a fast seed does not skip through a small enemy between two frames", () => {
  const shots = createOwnShots();
  shots.add(seed(), 0, SHOOTER.range);

  const impacts = [...shots.frame(0, []), ...shots.frame(400, [{ id: 1, x: 3, z: 0, radius: 0.2 }])];

  expect(impacts).toHaveLength(1);
});

test("crossbow bolts and tomatoes are left to fly on", () => {
  const shots = createOwnShots();
  shots.add({ ...seed(), weapon: "crossbow" }, 0, SHOOTER.range);

  expect(shots.frame(300, [{ id: 1, x: 3, z: 0, radius: 1 }])).toEqual([]);
});

test("a seed that reached the end of its flight is forgotten", () => {
  const shots = createOwnShots();
  shots.add(seed(2), 0, 2);
  shots.frame(500, []);

  expect(shots.frame(600, [{ id: 1, x: 1, z: 0, radius: 1 }])).toEqual([]);
});

test("a seed that something in the way stopped short shows where it stopped, and one that flew its whole way does not", () => {
  const shots = createOwnShots();
  shots.add(seed(3), 0, SHOOTER.range);
  shots.add({ ...seed(), z: 5 }, 0, SHOOTER.range);

  const impacts = [];
  for (let now = 0; now < 1000; now += FRAME_MS) impacts.push(...shots.frame(now, []));

  expect(impacts).toEqual([{ id: null, angle: 0, x: 3, z: 0 }]);
});
