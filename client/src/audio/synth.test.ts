import { expect, test } from "vitest";
import { leveled, loudness, peak } from "./loudness";
import { fold, RATE, render } from "./synth";

const tone = (gain: number, pitch = 1000) => render([{ wave: "sine", pitch, hold: 0.5, fall: 0.1, gain }]);

/** Counts upward crossings of zero, which for a plain tone is its pitch. */
function crossings(samples: Float32Array): number {
  return samples.reduce((count, value, at) => count + (value >= 0 && (samples[at - 1] ?? 0) < 0 ? 1 : 0), 0);
}

test("the same recipe always gives the same samples, noise included", () => {
  const recipe = [{ wave: "noise", fall: 0.1, scatter: { count: 5, over: 0.2 } }] as const;

  expect(render(recipe)).toEqual(render(recipe));
});

test("a tone has the pitch it was given, and one that glides ends where it should", () => {
  const steady = tone(1, 440).subarray(0, RATE / 4);
  const rising = render([{ wave: "sine", pitch: [200, 800], hold: 1, fall: 0.05 }]);

  expect(crossings(steady)).toBeCloseTo(110, -0.5);
  expect(crossings(rising.subarray(RATE * 0.9, RATE))).toBeGreaterThan(2 * crossings(rising.subarray(0, RATE * 0.1)));
});

test("sounds start and end in silence, so nothing clicks", () => {
  const samples = render([{ wave: "saw", pitch: 300, hold: 0.1, fall: 0.2 }]);

  expect(Math.abs(samples[0] ?? 1)).toBeLessThan(0.01);
  expect(Math.abs(samples.at(-1) ?? 1)).toBeLessThan(0.01);
});

test("a loop carries whatever rings past its end over to its beginning", () => {
  const ringing = Float32Array.from([1, 2, 3, 4, 5]);

  expect([...fold(ringing, 3)]).toEqual([5, 7, 3]);
});

test("leveling brings any recording to the same loudness", () => {
  const quiet = leveled(tone(0.01), RATE, -24);
  const loud = leveled(tone(0.9), RATE, -24);

  expect(loudness(quiet, RATE)).toBeCloseTo(-24, 1);
  expect(loudness(loud, RATE)).toBeCloseTo(-24, 1);
});

test("leveling never clips, even when asked for more than fits", () => {
  expect(peak(leveled(tone(0.5), RATE, 0))).toBeLessThan(1);
});

test("a deep thump counts as quieter than a tone of the same strength, as it does to the ear", () => {
  expect(loudness(tone(0.5, 60), RATE)).toBeLessThan(loudness(tone(0.5, 1000), RATE) - 12);
});

test("silence stays silence", () => {
  expect(leveled(new Float32Array(100), RATE, -20).every((value) => value === 0)).toBe(true);
});
