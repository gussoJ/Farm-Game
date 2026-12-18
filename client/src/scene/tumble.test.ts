import { describe, expect, test } from "vitest";
import { ROLL, TICK_HZ } from "../../../shared/tuning";
import { createTrail, createTumble } from "./tumble";

const SECONDS = ROLL.ticks / TICK_HZ;

/** Rolls for as long as the rules do, at a frame rate, and returns how long the picture rolled. */
function rollAt(framesPerSecond: number) {
  const tumble = createTumble(SECONDS);
  const frame = 1 / framesPerSecond;
  let [starts, ends, rolled] = [0, 0, 0];
  for (let time = 0; time < 1; time += frame) {
    const { started, ended } = tumble.update(time < SECONDS, time < SECONDS ? ROLL.speed : 0, frame);
    starts += Number(started);
    ends += Number(ended);
    if (tumble.stage()) rolled += frame;
  }
  return { starts, ends, rolled, frame };
}

describe("createTumble", () => {
  test.each([20, 60, 144])("rolls once, for as long as the rules, at %i frames per second", (framesPerSecond) => {
    const { starts, ends, rolled, frame } = rollAt(framesPerSecond);

    expect([starts, ends]).toEqual([1, 1]);
    expect(Math.abs(rolled - SECONDS)).toBeLessThan(frame * 1.5);
  });

  test("a partner's roll waits until they are seen to move", () => {
    const tumble = createTumble(SECONDS);

    expect(tumble.update(true, 0, 0.05).started).toBe(false);
    expect(tumble.update(true, ROLL.speed, 0.05).started).toBe(true);
  });

  test("rolling against a wall still shows", () => {
    const tumble = createTumble(SECONDS);

    const starts = Array.from({ length: 5 }, () => tumble.update(true, 0, 0.05).started);

    expect(starts.filter(Boolean)).toHaveLength(1);
  });
});

describe("createTrail", () => {
  /** Streaks left by one second of safe rolling at a frame rate. */
  function streaksAt(framesPerSecond: number): number {
    const isDue = createTrail();
    return Array.from({ length: framesPerSecond }, () => isDue(true, 1 / framesPerSecond)).filter(Boolean).length;
  }

  test.each([144, 240])("leaves as many streaks at %i frames per second as at 60", (framesPerSecond) => {
    expect(Math.abs(streaksAt(framesPerSecond) - streaksAt(60))).toBeLessThanOrEqual(1);
  });

  test("leaves one streak a frame at 60 frames per second, and never more on a slow screen", () => {
    expect(streaksAt(60)).toBeGreaterThanOrEqual(59);
    expect(streaksAt(20)).toBe(20);
  });

  test("leaves nothing once the roll is no longer safe", () => {
    const isDue = createTrail();

    isDue(true, 0.016);

    expect(isDue(false, 1)).toBe(false);
    expect(isDue(true, 0.001)).toBe(false);
  });
});
