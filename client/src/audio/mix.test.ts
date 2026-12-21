import { expect, test } from "vitest";
import { inTurn, isDoubled, loopChanges, makeRoom, placeFrom, varyPitch } from "./mix";

const HERE = { x: 2, z: -1 };

test("pitch varies by at most 5% either way, and is untouched in the middle", () => {
  expect(varyPitch(0)).toBeCloseTo(0.95);
  expect(varyPitch(0.5)).toBe(1);
  expect(varyPitch(1)).toBeCloseTo(1.05);
});

test("a sound right here is full and centered", () => {
  expect(placeFrom(HERE, HERE, true)).toEqual({ gain: 1, pan: 0 });
});

test("sounds get quieter with every step away, but are never cut off", () => {
  const gains = [0, 3, 6, 12, 24, 34].map((meters) => placeFrom(HERE, { x: HERE.x, z: HERE.z + meters }, true).gain);

  expect(gains).toEqual([...gains].sort((a, b) => b - a));
  expect(gains[2]).toBeLessThan(0.75);
  expect(gains[4]).toBeLessThan(0.2);
  expect(gains[5]).toBeGreaterThan(0);
});

test("a sound that must not be missed keeps its volume at any distance, and still has a side", () => {
  expect(placeFrom(HERE, { x: HERE.x - 30, z: 0 }, false)).toEqual({ gain: 1, pan: expect.closeTo(-0.8) as number });
});

test("sounds lean to the side they come from, and never leave the other ear empty", () => {
  const pan = (dx: number) => placeFrom(HERE, { x: HERE.x + dx, z: HERE.z }, true).pan;

  expect(pan(5)).toBeGreaterThan(0);
  expect(pan(-5)).toBe(-pan(5));
  expect(pan(1000)).toBeLessThan(1);
});

test("plays freely while there is room", () => {
  expect(makeRoom([1, 0.2], 0.1, 3)).toEqual({ play: true, stop: null });
});

test("when full, a louder sound replaces the quietest one", () => {
  expect(makeRoom([1, 0.2, 0.5], 0.4, 3)).toEqual({ play: true, stop: 1 });
});

test("when full, a sound quieter than all the others is not played", () => {
  expect(makeRoom([1, 0.2, 0.5], 0.1, 3)).toEqual({ play: false, stop: null });
});

test("when full of equals, the oldest makes way, so your own repeated actions always sound", () => {
  expect(makeRoom([1, 1, 1], 1, 3)).toEqual({ play: true, stop: 0 });
});

test("a loop starts once, however often it is asked for, and stops when no longer wanted", () => {
  expect(loopChanges(new Set(), new Set(["sizzle"]), true)).toEqual({ start: ["sizzle"], stop: [] });
  expect(loopChanges(new Set(["sizzle"]), new Set(["sizzle"]), true)).toEqual({ start: [], stop: [] });
  expect(loopChanges(new Set(["sizzle"]), new Set(), true)).toEqual({ start: [], stop: ["sizzle"] });
});

test("a hidden tab silences every loop, and coming back starts only those still wanted", () => {
  expect(loopChanges(new Set(["sizzle", "alarm"]), new Set(["sizzle", "alarm"]), false)).toEqual({
    start: [],
    stop: ["sizzle", "alarm"],
  });
  expect(loopChanges(new Set(), new Set(["alarm"]), true)).toEqual({ start: ["alarm"], stop: [] });
});

test("the same sound twice at the same moment plays once, unless the second one is closer", () => {
  const playing = [{ gain: 0.5, at: 10 }];

  expect(isDoubled(playing, 0.5, 10.01)).toBe(true);
  expect(isDoubled(playing, 0.9, 10.01)).toBe(false);
  expect(isDoubled(playing, 0.5, 10.2)).toBe(false);
  expect(isDoubled([], 1, 0)).toBe(false);
});

test("sounds heard at the same moment, as a row of crops comes up, take turns; one heard later starts a new run", () => {
  const first = inTurn(null, 1000);
  const second = inTurn(first, 1002);
  const third = inTurn(second, 1003);
  const later = inTurn(third, 1100);

  expect([first, second, third, later].map(({ turn }) => turn)).toEqual([0, 1, 2, 0]);
});
