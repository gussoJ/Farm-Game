import { describe, expect, test } from "vitest";
import { leveled, loudness, peak } from "./loudness";
import { isDoubled, makeRoom, placeFrom } from "./mix";
import { USUAL_VOICES } from "./player";
import { LOOPS, type Loop, type Sound, SOUNDS } from "./sounds";
import { generate, RATE } from "./synth";

/** 3 decibels under full, so several sounds can land together without clipping. */
const HIGHEST_PEAK = 0.7;
/** Samples on each side of the seam to compare it with. About 10 milliseconds. */
const AROUND = 441;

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
    expect(peak(samples)).toBeLessThan(HIGHEST_PEAK);
  });
});

test.each(Object.entries(LOOPS))("%s has no click where it repeats", (_, loop) => {
  const samples = played(loop);
  const steps = samples.map((value, index) => Math.abs(value - (samples.at(index - 1) ?? 0)));

  // The first step is the one across the seam, so it must be no bigger than the ones right around it.
  expect(steps[0]).toBeLessThanOrEqual(Math.max(peak(steps.subarray(1, AROUND)), peak(steps.subarray(-AROUND))));
});

/**
 * Ten turrets of one make in a row, 2 m apart, the nearest at the listener's feet, all heard in the same moment: what the player lets
 * through of them, added up sample on sample. The farthest is heard first, so each nearer one is louder than all before it and none is
 * dropped as a double: the worst there is.
 */
function tenAtOnce(sound: Sound): Float32Array {
  const gains = Array.from({ length: 10 }, (_, index) => placeFrom({ x: 0, z: 0 }, { x: 0, z: 2 * index }, true).gain);
  let playing: readonly { readonly gain: number; readonly at: number }[] = [];
  for (const gain of gains.toReversed()) {
    const room = makeRoom(playing.map((each) => each.gain), gain, sound.voices ?? USUAL_VOICES);
    if (isDoubled(playing, gain, 0) || !room.play) continue;
    playing = [...playing.filter((_, index) => index !== room.stop), { gain, at: 0 }];
  }
  const all = playing.reduce((sum, each) => sum + each.gain, 0);
  return played(sound).map((value) => value * all);
}

test.each(["turretShot", "turretMortar", "turretBolt", "rattled"] as const)("ten turrets at once, heard as %s, are no louder than one shot of the player's own Seed Shooter", (name) => {
  const heard = tenAtOnce(SOUNDS[name]);

  // The nearest one is always heard, whole.
  expect(loudness(heard, RATE)).toBeGreaterThan(SOUNDS[name].level - 0.5);
  expect(loudness(heard, RATE)).toBeLessThanOrEqual(SOUNDS.shot.level);
  expect(peak(heard)).toBeLessThan(HIGHEST_PEAK);
});

test("a turret's shell and bolt stay under the same shot from a player's own mortar and crossbow, since those are aimed and these go on all night", () => {
  expect(SOUNDS.turretMortar.level).toBeLessThanOrEqual(SOUNDS.shotMortar.level - 3);
  expect(SOUNDS.turretBolt.level).toBeLessThanOrEqual(SOUNDS.shotCrossbow.level - 3);
});

test("footsteps stay far under a shot, and the stove alarm is the loudest thing there is", () => {
  for (const step of [SOUNDS.stepGrass, SOUNDS.stepSoil, SOUNDS.stepPath]) expect(step.level).toBeLessThan(SOUNDS.shot.level - 12);
  expect(Math.max(...table.map(([, { level }]) => level))).toBe(LOOPS.alarm.level);
});
