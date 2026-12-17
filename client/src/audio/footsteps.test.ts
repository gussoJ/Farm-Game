import { expect, test } from "vitest";
import { tileCenter } from "../../../shared/field";
import { WELL } from "../../../shared/tuning";
import { createFootsteps, STEP_METERS, surfaceAt } from "./footsteps";

/** Walks along the grass behind the field in small frames, and counts the steps heard. */
function walk(step: ReturnType<typeof createFootsteps>, from: number, meters: number, frame = 0.075): number {
  let heard = 0;
  for (let x = 0; x <= meters; x += frame) if (step({ x: from + x, z: 10 })) heard += 1;
  return heard;
}

test("steps come from the distance walked, not from the frame rate", () => {
  expect(walk(createFootsteps(), -10, STEP_METERS * 8 + 0.1)).toBe(8);
  expect(walk(createFootsteps(), -10, STEP_METERS * 8 + 0.1, 0.3)).toBe(8);
});

test("standing still is silent, and the next walk starts a fresh step", () => {
  const step = createFootsteps();
  walk(step, 0, STEP_METERS * 0.9);

  const standing = [1, 2, 3].map(() => step({ x: 5, z: 10 }));
  const heard = walk(step, 5, STEP_METERS * 0.9);

  expect(standing.slice(1)).toEqual([null, null]);
  expect(heard).toBe(0);
});

test("being moved across the farm in one frame is not a step", () => {
  const step = createFootsteps();
  step({ x: -10, z: 10 });

  expect(step({ x: 10, z: 10 })).toBeNull();
});

test("the ground under the feet decides the sound: the field, the paths along it and to the well, or grass", () => {
  expect(surfaceAt(tileCenter(0))).toBe("stepSoil");
  expect(surfaceAt({ x: 5.4, z: -6.8 })).toBe("stepPath");
  expect(surfaceAt({ x: WELL.x, z: WELL.z })).toBe("stepPath");
  expect(surfaceAt({ x: -15, z: 12 })).toBe("stepGrass");
});
