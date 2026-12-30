import { describe, expect, test } from "vitest";
import { SLUG_ATTACK } from "./attacks";
import { dazedPose, type SlugPose, slugPose, stunnedPose, TEMPER_LOOKS, THROW, thrownArc } from "./slugPose";

describe("slugPose", () => {
  test("rears up higher and higher through the windup", () => {
    const early = slugPose("windup", 0.1, 0);
    const late = slugPose("windup", SLUG_ATTACK.windup * 0.9, 0);

    expect(late.rear).toBeGreaterThan(early.rear);
    expect(late.tall).toBeGreaterThan(1);
  });

  test("shivers only once the aim of the windup is fixed", () => {
    expect(slugPose("windup", SLUG_ATTACK.lock * 0.5, 0).shiver).toBe(0);
    expect(slugPose("windup", SLUG_ATTACK.lock + 0.1, 0).shiver).toBeGreaterThan(0);
  });

  test("stretches out long and low in the lunge", () => {
    const pose = slugPose("lunge", 0.05, 0);

    expect(pose.long).toBeGreaterThan(1.3);
    expect(pose.tall).toBeLessThan(1);
  });

  test("lies flat and sways while it recovers", () => {
    const a = slugPose("recover", 0.3, 0);
    const b = slugPose("recover", 0.6, 0);

    expect(a.tall).toBeLessThan(0.7);
    expect(a.wobble).not.toBeCloseTo(b.wobble);
  });

  test("crawls longer when it moves faster, so its pulses show", () => {
    expect(slugPose("crawl", 0, 1).long).toBeGreaterThan(slugPose("crawl", 0, 0).long);
  });

  test("flinches back in the first moment of being hurt", () => {
    expect(slugPose("hurt", 0.05, 0).rear).toBeLessThan(0);
  });

  test("every act eases from the plain crawl at its start, so nothing jumps", () => {
    for (const act of ["windup", "recover", "hurt", "retreat", "eat", "leave"] as const) {
      const start = slugPose(act, 0, 0);
      expect(Math.abs(start.long - 1) + Math.abs(start.tall - 1) + Math.abs(start.rear)).toBeLessThan(0.2);
    }
  });

  test("a stunned slug tips over onto its side and sways there, and no other act tips it", () => {
    const early = stunnedPose(0.6);
    const late = stunnedPose(0.9);

    expect(early.tip).toBeCloseTo(1);
    expect(early.wobble).not.toBeCloseTo(late.wobble);
    expect(stunnedPose(0).tip).toBe(0);
    for (const act of ["crawl", "eat", "windup", "lunge", "recover", "hurt", "retreat", "leave"] as const) expect(slugPose(act, 0.3, 0.5).tip).toBe(0);
  });

  test("a thrown slug lies low and shakes its head, and is itself again as it crawls on", () => {
    const poses = [-0.2, -0.12, -0.04, 0.04].map(dazedPose);

    for (const pose of poses) expect(pose.tall).toBeLessThan(0.9);
    expect(Math.max(...poses.map(({ wobble }) => wobble))).toBeGreaterThan(0.2);
    expect(Math.min(...poses.map(({ wobble }) => wobble))).toBeLessThan(-0.2);
    // On its side is what a stunned one does.
    expect(poses.every(({ tip }) => tip === 0)).toBe(true);
    for (const [key, value] of Object.entries(slugPose("crawl", 0, 0))) expect(dazedPose(SLUG_ATTACK.hurt)[key as keyof SlugPose]).toBeCloseTo(value);
  });

  test("a slug thrown off its crop flies there in an arc, turning over once, and lands where the rules put it", () => {
    const from = { x: 0, z: 0 };
    const to = { x: 1.5, z: 0 };
    const waiting = thrownArc(from, to, -THROW.wait / 2);
    const halfway = thrownArc(from, to, THROW.seconds / 2);
    const landed = thrownArc(from, to, THROW.seconds);

    expect(waiting).toEqual({ x: 0, z: 0, up: 0, flip: 0 });
    expect(halfway.x).toBeCloseTo(0.75);
    expect(halfway.up).toBeCloseTo(THROW.height);
    expect(halfway.flip).toBeCloseTo(Math.PI);
    expect(landed.x).toBeCloseTo(1.5);
    expect(landed.up).toBeCloseTo(0);
  });

  test("tempers differ in size, so they can be told apart without color", () => {
    expect(TEMPER_LOOKS.shy.size).toBeLessThan(TEMPER_LOOKS.greedy.size);
    expect(TEMPER_LOOKS.greedy.wide).toBeGreaterThan(TEMPER_LOOKS.bold.wide);
  });
});
