import { describe, expect, test } from "vitest";
import { leveled, loudness, peak } from "./loudness";
import { LOOPS, type Loop, type Sound, SOUNDS } from "./sounds";
import { generate, RATE } from "./synth";

const table: readonly (readonly [string, Sound & Partial<Loop>])[] = Object.entries({ ...SOUNDS, ...LOOPS });

function played({ source, level, seconds }: Sound & Partial<Loop>): Float32Array {
  if (typeof source === "string") throw new Error("A file can only be measured on the sound board");
  return leveled(generate(source, seconds), RATE, level);
}
const generated = table.filter(([, { source }]) => typeof source !== "string");

describe.each(generated)("%s", (_, sound) => {
  test("reaches its loudness with room to spare", () => {
    const samples = played(sound);

    expect(loudness(samples, RATE)).toBeCloseTo(sound.level, 1);
    expect(peak(samples)).toBeLessThan(0.8);
  });
});

test.each(Object.entries(LOOPS))("%s has no click where it repeats", (_, loop) => {
  const samples = played(loop);
  const steps = samples.map((value, index) => Math.abs(value - (samples.at(index - 1) ?? 0)));

  // The first step is the one across the seam, so it must be nothing special.
  expect(steps[0]).toBeLessThanOrEqual(peak(steps.subarray(1)));
});

test("footsteps stay far under a shot, and the stove alarm is the loudest thing there is", () => {
  for (const step of [SOUNDS.stepGrass, SOUNDS.stepSoil, SOUNDS.stepPath]) expect(step.level).toBeLessThan(SOUNDS.shot.level - 15);
  expect(Math.max(...table.map(([, { level }]) => level))).toBe(LOOPS.alarm.level);
});
