import { describe, expect, test } from "vitest";
import { ladderFor, newScaler, qualityFor, samplesFor, type Scaler, scalerStep, START_WAIT } from "./resolution";

const SMOOTH = 1 / 60;
const SLOW = 1 / 25;

/** Feeds the same frame time for some seconds. */
function run(from: Scaler, seconds: number, frame: number, rungs = 5): Scaler {
  let state = from;
  for (let at = 0; at < seconds; at += frame) state = scalerStep(state, frame, rungs);
  return state;
}

test("a steady 60 fps never changes the picture", () => {
  const state = run(newScaler(), 10, SMOOTH);

  expect(state.rung).toBe(0);
});

test("one long hitch does not lower the resolution", () => {
  let state = run(newScaler(), 5, SMOOTH);

  state = scalerStep(state, 1.5, 5);
  state = run(state, 5, SMOOTH);

  expect(state.rung).toBe(0);
});

test("a few seconds of slow frames lower the resolution by one step", () => {
  const state = run(newScaler(), 3, SLOW);

  expect(state.rung).toBe(1);
});

test("slow frames right after a change are not counted, so one step is not followed at once by another", () => {
  const state = run(newScaler(), 3, SLOW);
  const soon = run(state, 1, SLOW);

  expect(soon.rung).toBe(1);
});

test("it keeps lowering while frames stay slow, but stops at the last step", () => {
  const state = run(newScaler(), 60, SLOW, 3);

  expect(state.rung).toBe(2);
});

test("a hidden tab, which delivers no frames and then one huge one, changes nothing", () => {
  let state = run(newScaler(), 5, SMOOTH);

  state = scalerStep(state, 30, 5);
  state = scalerStep(state, Number.NaN, 5);
  state = scalerStep(state, -1, 5);

  expect(state.rung).toBe(0);
});

test("after a long calm spell it tries a sharper picture again", () => {
  const lowered = run(newScaler(), 3, SLOW);

  const state = run(lowered, START_WAIT + 3, SMOOTH);

  expect(state.rung).toBe(0);
});

test("it does not try a sharper picture before the calm spell is over", () => {
  const lowered = run(newScaler(), 3, SLOW);

  const state = run(lowered, START_WAIT - 3, SMOOTH);

  expect(state.rung).toBe(1);
});

test("a sharper picture that turns out too slow is dropped again, and the next try waits longer", () => {
  const lowered = run(newScaler(), 3, SLOW);
  const tried = run(lowered, START_WAIT + 2, SMOOTH);
  expect(tried.rung).toBe(0);

  const failed = run(tried, 4.5, SLOW);
  const later = run(failed, START_WAIT + 3, SMOOTH);

  expect(failed.rung).toBe(1);
  expect(later.rung).toBe(1);
});

test("a sharper picture that holds up lets the next try come at the normal wait", () => {
  const lowered = run(newScaler(), 3, SLOW, 3);
  const lowest = run(lowered, 10, SLOW, 3);
  expect(lowest.rung).toBe(2);

  const oneUp = run(lowest, START_WAIT + 3, SMOOTH, 3);
  const twoUp = run(oneUp, START_WAIT + 12, SMOOTH, 3);

  expect(oneUp.rung).toBe(1);
  expect(twoUp.rung).toBe(0);
});

test("a window with fewer steps than the saved step is read as its last step", () => {
  const state = run(newScaler(), 60, SLOW, 5);

  expect(scalerStep(state, SMOOTH, 2).rung).toBe(1);
});

test("the ladder starts at the screen's own ratio, capped at 2, and goes down to a size that stays readable", () => {
  expect(ladderFor(2, 900)).toEqual([2, 1.5, 1.25, 1, 0.8, 0.65]);
  expect(ladderFor(3, 900)[0]).toBe(2);
  expect(ladderFor(1.75, 900)).toEqual([1.75, 1.5, 1.25, 1, 0.8, 0.65]);
  expect(ladderFor(1, 900)).toEqual([1, 0.8, 0.65]);
});

test("small windows never get a picture under the least height that keeps outlines readable", () => {
  expect(ladderFor(1, 600)).toEqual([1]);
  expect(ladderFor(1, 300)).toEqual([1]);
  expect(ladderFor(2, 400)).toEqual([2, 1.5]);
});

test("sharp screens need fewer edge samples, and the weaker settings need fewer still", () => {
  expect(samplesFor("high", 1)).toBe(4);
  expect(samplesFor("high", 2)).toBe(2);
  expect(samplesFor("medium", 1)).toBe(2);
  expect(samplesFor("medium", 1.5)).toBe(0);
  expect(samplesFor("low", 1.25)).toBe(2);
  expect(samplesFor("low", 2)).toBe(0);
});

describe("the first graphics setting", () => {
  test("is low when nothing but the processor draws", () => {
    expect(qualityFor("ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero)), SwiftShader driver)")).toBe("low");
  });

  test("is medium on graphics built into an older laptop or a phone", () => {
    expect(qualityFor("ANGLE (Intel, Intel(R) UHD Graphics 620 Direct3D11 vs_5_0 ps_5_0, D3D11)")).toBe("medium");
    expect(qualityFor("Mali-G78")).toBe("medium");
  });

  test("leaves strong graphics alone", () => {
    expect(qualityFor("ANGLE (Apple, ANGLE Metal Renderer: Apple M2, Unspecified Version)")).toBeNull();
    expect(qualityFor("ANGLE (Intel, Intel(R) Iris(R) Xe Graphics Direct3D11 vs_5_0 ps_5_0, D3D11)")).toBeNull();
    expect(qualityFor("ANGLE (NVIDIA, NVIDIA GeForce RTX 3060)")).toBeNull();
  });
});
