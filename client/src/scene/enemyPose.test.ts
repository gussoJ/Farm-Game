import { describe, expect, test } from "vitest";
import { beetlePose, spitterPose } from "./enemyPose";
import { BEETLE_ATTACK, type BeetleAct, SPITTER_ATTACK, type SpitterAct } from "./phase2";

describe("beetlePose", () => {
  test("lowers its horn to scrape, and trembles only once the aim is fixed", () => {
    expect(beetlePose("scrape", 0.3).pitch).toBeLessThan(-0.2);
    expect(beetlePose("scrape", BEETLE_ATTACK.lock * 0.5).shiver).toBe(0);
    expect(beetlePose("scrape", BEETLE_ATTACK.lock + 0.1).shiver).toBeGreaterThan(0);
  });

  test("raises its shell higher and higher before a slam", () => {
    expect(beetlePose("raise", BEETLE_ATTACK.slam * 0.9).pitch).toBeGreaterThan(beetlePose("raise", 0.2).pitch);
  });

  test("lies on its back when turned over, and rolls back at the end", () => {
    expect(beetlePose("flipped", 1).flip).toBe(1);
    expect(beetlePose("flipped", BEETLE_ATTACK.flipped).flip).toBeLessThan(0.05);
  });

  test("tips over and sways while staggered, and stands straight in every other act", () => {
    expect(beetlePose("staggered", 0.6).tip).toBeCloseTo(1);
    expect(beetlePose("staggered", 0.6).wobble).not.toBeCloseTo(beetlePose("staggered", 0.9).wobble);
    for (const act of ["march", "scrape", "charge", "flipped", "raise", "slam", "open", "hurt", "dig"] satisfies BeetleAct[]) expect(beetlePose(act, 0.3).tip).toBe(0);
  });

  test("every act starts close to the plain walk, so nothing jumps", () => {
    for (const act of ["scrape", "charge", "flipped", "raise", "open", "staggered", "hurt", "dig"] satisfies BeetleAct[]) {
      const start = beetlePose(act, 0);
      expect(Math.abs(start.pitch) + Math.abs(start.flip) + Math.abs(start.tall - 1)).toBeLessThan(0.1);
    }
  });
});

describe("spitterPose", () => {
  test("its throat swells and glows through the windup, and empties when it spits", () => {
    expect(spitterPose("swell", SPITTER_ATTACK.swell).swell).toBeGreaterThan(2);
    expect(spitterPose("swell", SPITTER_ATTACK.swell).glow).toBeCloseTo(1);
    expect(spitterPose("spit", 0).swell).toBeLessThan(1);
  });

  test("tips over while staggered, and only then", () => {
    expect(spitterPose("staggered", 0.6).tip).toBeCloseTo(1);
    for (const act of ["creep", "back", "swell", "spit", "hurt"] satisfies SpitterAct[]) expect(spitterPose(act, 0.3).tip).toBe(0);
  });

  test("every act but the spit starts close to the plain creep", () => {
    for (const act of ["creep", "back", "swell", "staggered", "hurt"] satisfies SpitterAct[]) {
      const start = spitterPose(act, 0);
      expect(Math.abs(start.pitch) + Math.abs(start.swell - 1) + Math.abs(start.tall - 1)).toBeLessThan(0.1);
    }
  });
});
