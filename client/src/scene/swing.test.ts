import { describe, expect, test } from "vitest";
import { WOBBLER } from "../../../shared/tuning";
import { createSwing, RESTING, type SwingPose } from "./swing";
import { createWobble } from "./wobble";

const FRAME = 1 / 60;
const WAIT = WOBBLER.levels[0].cooldown;

/** Every pose of `seconds`, frame by frame. */
const play = (swing: ReturnType<typeof createSwing>, seconds: number): readonly SwingPose[] => Array.from({ length: Math.round(seconds / FRAME) }, () => swing.step(FRAME));
const last = (poses: readonly SwingPose[]): SwingPose => poses.at(-1) ?? RESTING;

describe("a swing", () => {
  test("rests on the right until the first one", () => {
    expect(last(play(createSwing(), 1))).toEqual(RESTING);
    expect(RESTING).toEqual({ across: 1, force: 0 });
  });

  test("is across the aim within a tenth of a second, since what it hits is hit at once", () => {
    const swing = createSwing();
    swing.start(WAIT);

    const poses = play(swing, 0.1);

    expect(last(poses).across).toBeLessThan(0);
    expect(Math.max(...poses.map(({ force }) => force))).toBeCloseTo(1, 1);
  });

  test("ends on the left and stays there for the whole wait, so the next one comes back the other way", () => {
    const swing = createSwing();
    swing.start(WAIT);
    expect(last(play(swing, WAIT))).toMatchObject({ across: -1 });

    swing.start(WAIT);
    expect(swing.side()).toBe(-1);
    expect(last(play(swing, WAIT)).across).toBeCloseTo(1);

    swing.start(WAIT);
    expect(swing.side()).toBe(1);
  });

  test("comes back to the right by itself when no other follows", () => {
    const swing = createSwing();
    swing.start(WAIT);

    expect(last(play(swing, WAIT * 2))).toEqual(RESTING);
  });

  test("is as long as its wait, so a quicker toy is seen to be quicker", () => {
    const [slow, quick] = [createSwing(), createSwing()];
    slow.start(0.45);
    quick.start(0.225);

    expect(last(play(quick, 2 * FRAME)).across).toBeCloseTo(last(play(slow, 4 * FRAME)).across);
  });

  test("never jumps, whenever the next one starts or a dodge cuts it short", () => {
    const swing = createSwing();
    const poses = [WAIT, 0.05, WAIT * 1.4, 0.2].flatMap((pause) => {
      swing.start(WAIT);
      return play(swing, pause);
    });
    swing.cut();
    const all = [RESTING, ...poses, ...play(swing, 0.5)];

    const steps = all.slice(1).map(({ across }, index) => Math.abs(across - (all[index]?.across ?? 0)));

    // The quickest frame of a stroke covers under half of the way.
    expect(Math.max(...steps)).toBeLessThan(0.9);
    expect(last(all)).toEqual(RESTING);
  });

  test("a dodge takes the force out of it at once", () => {
    const swing = createSwing();
    swing.start(WAIT);
    play(swing, 0.05);
    swing.cut();

    expect(play(swing, 0.1).every(({ force }) => force === 0)).toBe(true);
  });
});

describe("the wobble of a rubber rod", () => {
  /** The bend, frame by frame, of a rod whose hand turns by `turns` and then holds still. */
  const shaken = (turns: readonly number[], seconds: number, frame = FRAME): readonly number[] => {
    const wobble = createWobble();
    return [...turns, ...Array.from({ length: Math.round(seconds / frame) }, () => 0)].map((turned) => wobble.step(turned, frame));
  };

  test("its end lags behind the hand, whips past it, and shivers out", () => {
    const bends = shaken(Array.from({ length: 9 }, () => 0.25), 2);

    expect(Math.min(...bends)).toBeLessThan(-0.5);
    expect(Math.max(...bends)).toBeGreaterThan(0.25);
    expect(Math.max(...bends.slice(-20).map(Math.abs))).toBeLessThan(0.02);
  });

  test("is never bent further than rubber goes, however hard it is whipped or slow the screen is", () => {
    for (const frame of [1 / 144, 1 / 60, 1 / 10]) {
      const bends = shaken(Array.from({ length: 30 }, (_, index) => (index % 2 === 0 ? 2.5 : -2.5)), 1, frame);

      expect(bends.every(Number.isFinite)).toBe(true);
      expect(Math.max(...bends.map(Math.abs))).toBeLessThanOrEqual(1.3);
    }
  });

  test("stands still in a still hand", () => {
    expect(shaken([], 0.5).every((bend) => bend === 0)).toBe(true);
  });
});
