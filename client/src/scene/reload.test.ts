import { describe, expect, test } from "vitest";
import { EMPTY_TREE } from "../../../shared/skills";
import type { WeaponHolder as Weapon } from "../../../shared/state";
import { BLUEPRINT_EFFECTS, BLUNDERBUSS, CROSSBOW, MORTAR, SHOOTER } from "../../../shared/tuning";
import { blowOf, createReload, cutShort, firing, poseOf, READY, reloading, waitOf, type Pose } from "./reload";

const WEAPONS: readonly Weapon[] = ["shooter", "crossbow", "mortar", "blunderbuss"];
const CRAFTED: readonly Weapon[] = ["crossbow", "mortar", "blunderbuss"];
/** Moments of a wait, from just after the shot to its end. */
const moments = (from = 0.004, step = 1 / 250): readonly number[] => Array.from({ length: Math.floor((1 - from) / step) + 1 }, (_, index) => Math.min(1, from + index * step));
const fields = Object.keys(READY) as readonly (keyof Pose)[];
const firstWhere = (weapon: Weapon, is: (pose: Pose) => boolean): number => moments().find((t) => is(poseOf(weapon, t))) ?? Infinity;

describe.each(WEAPONS)("the %s between two shots", (weapon) => {
  test("is thrown at once, and has come back well before the wait is over", () => {
    const thrown = moments().map((t) => firing(weapon, t));

    expect(Math.max(...thrown)).toBeCloseTo(1, 1);
    expect(moments()[thrown.indexOf(Math.max(...thrown))]).toBeLessThan(0.15);
    expect(firing(weapon, 0.6)).toBe(0);
  });

  test("shows the throw and the loading in one pose", () => {
    for (const t of [0.03, 0.08, 0.2, 0.7]) expect(poseOf(weapon, t)).toEqual({ ...reloading(weapon, t), thrown: firing(weapon, t) });
    expect(poseOf(weapon, 0.08).thrown).toBeGreaterThan(0.6);
  });

  test("is ready exactly when the wait is over, and not before", () => {
    expect(poseOf(weapon, 1)).toEqual(READY);
    expect(poseOf(weapon, 1.4)).toEqual(READY);
    expect(poseOf(weapon, 0.5)).not.toEqual(READY);
    expect(poseOf(weapon, 0.86)).not.toEqual(READY);
  });

  test("never jumps once the shot has left", () => {
    const poses = moments().map((t) => poseOf(weapon, t));

    const steps = poses.slice(1).flatMap((pose, index) => fields.map((field) => Math.abs(pose[field] - (poses[index]?.[field] ?? 0))));

    expect(Math.max(...steps)).toBeLessThan(0.14);
  });

  test("keeps every share between nothing and all of it, and one hand in one place", () => {
    for (const t of moments()) {
      const pose = poseOf(weapon, t);
      for (const field of fields.filter((each) => each !== "wobble" && each !== "bend")) {
        expect(pose[field]).toBeGreaterThanOrEqual(0);
        expect(pose[field]).toBeLessThanOrEqual(1);
      }
      expect(Math.abs(pose.bend)).toBeLessThanOrEqual(1);
      expect(pose.atWork + pose.atBelt).toBeLessThanOrEqual(1.0001);
    }
  });

  test("with less motion asked for, loses the shake that is only for show and nothing else", () => {
    for (const t of moments(0.004, 1 / 50)) {
      const calm = reloading(weapon, t, true);

      expect(calm.wobble).toBe(0);
      expect({ ...calm, wobble: 0 }).toEqual({ ...reloading(weapon, t), wobble: 0 });
    }
  });
});

test.each(CRAFTED)("the %s has nothing in it right after its shot, and the hand fetches the next one from the belt", (weapon) => {
  const after = poseOf(weapon, 0.01);

  expect(after.round).toBe(0);
  expect(after.seated).toBe(0);
  expect(Math.max(...moments().map((t) => poseOf(weapon, t).atBelt))).toBeCloseTo(1, 2);
  expect(firstWhere(weapon, ({ round }) => round === 1)).toBeLessThan(firstWhere(weapon, ({ seated }) => seated > 0));
});

describe("what a shot does to the body", () => {
  test("is a rock and a dip for every weapon, or the shot is not felt from the game's height", () => {
    for (const weapon of WEAPONS) {
      const { rock, sink } = blowOf(weapon, 1);
      expect(rock).toBeGreaterThanOrEqual(0.12);
      expect(sink).toBeGreaterThan(0.2);
    }
    expect(blowOf("blunderbuss", 1).rock).toBe(Math.max(...WEAPONS.map((weapon) => blowOf(weapon, 1).rock)));
  });

  test("is less for a rapid Seed Shooter, so held down it stays a rhythm and never becomes a tremble", () => {
    const share = BLUEPRINT_EFFECTS.rapid.cooldown;
    const [plain, rapid] = [blowOf("shooter", SHOOTER.cooldown), blowOf("shooter", SHOOTER.cooldown * share)];

    expect(plain).toEqual(blowOf("shooter", 1));
    expect(rapid.rock).toBeCloseTo(plain.rock * share);
    expect(rapid.sink).toBeCloseTo(plain.sink * share);
  });
});

test("the Seed Shooter's slide runs back and forward, and the other hand stays out of it", () => {
  const poses = moments().map((t) => poseOf("shooter", t));

  expect(Math.min(...poses.map(({ shut }) => shut))).toBe(0);
  expect(poses.at(-1)?.shut).toBe(1);
  expect(Math.max(...poses.map(({ atWork, atBelt }) => atWork + atBelt))).toBe(0);
});

test("the crossbow's string snaps flat with the shot, is drawn by the hand on it, and only then gets its bolt", () => {
  expect(poseOf("crossbow", 0.01).shut).toBe(0);
  for (const t of moments()) {
    const { shut, atWork } = poseOf("crossbow", t);
    if (shut > 0.02 && shut < 0.98) expect(atWork).toBeGreaterThan(0.95);
  }
  expect(firstWhere("crossbow", ({ shut }) => shut === 1)).toBeLessThan(firstWhere("crossbow", ({ round }) => round > 0));
});

test("the whole body draws the crossbow: it bends over the bow to take the string, and is thrown back by the end of the pull", () => {
  const bendAt = (is: (pose: Pose) => boolean) => poseOf("crossbow", firstWhere("crossbow", is)).bend;

  expect(bendAt(({ shut }) => shut > 0)).toBeGreaterThan(0.8);
  expect(bendAt(({ shut }) => shut === 1)).toBeLessThan(-0.8);
  // And down over it once more as the bolt goes in.
  expect(Math.max(...moments(0.7).map((t) => poseOf("crossbow", t).bend))).toBeGreaterThan(0.4);
});

test("the next bolt is held up for a moment before it is laid on, long enough to be seen at the quickest level", () => {
  const quickest = Math.min(...CROSSBOW.levels.map(({ cooldown }) => cooldown));
  const step = 1 / 250;
  const shown = moments().filter((t) => { const { atBelt, round, seated } = poseOf("crossbow", t); return atBelt > 0.9 && round > 0.9 && seated === 0; });

  expect(shown.length * step * quickest).toBeGreaterThan(0.06);
});

test("the mortar smokes after its shot, takes its tomato, and is tamped only once the tomato is in", () => {
  expect(poseOf("mortar", 0.02).smoke).toBeGreaterThan(0.9);
  expect(poseOf("mortar", 0.6).smoke).toBe(0);
  const pressed = moments().filter((t) => poseOf("mortar", t).press > 0.01);

  expect(pressed.length).toBeGreaterThan(20);
  for (const t of pressed) expect(poseOf("mortar", t).seated).toBe(1);
  // Two pushes: it lets go in between.
  const middle = ((pressed[0] ?? 0) + (pressed.at(-1) ?? 0)) / 2;
  expect(poseOf("mortar", middle).press).toBeLessThan(0.1);
});

test("the blunderbuss breaks open, takes its seeds while it is wide open, and snaps shut faster than it opened", () => {
  const open = moments().filter((t) => poseOf("blunderbuss", t).shut === 0);
  const tipping = moments().filter((t) => { const { seated } = poseOf("blunderbuss", t); return seated > 0 && seated < 1; });
  const moving = moments().filter((t) => { const { shut } = poseOf("blunderbuss", t); return shut > 0 && shut < 1; });
  const [opening, shutting] = [moving.filter((t) => t < 0.5), moving.filter((t) => t > 0.5)];

  expect(open.length).toBeGreaterThan(80);
  for (const t of tipping) expect(poseOf("blunderbuss", t).shut).toBe(0);
  expect(shutting.length).toBeLessThan(opening.length);
  expect(Math.max(...moments().map((t) => Math.abs(poseOf("blunderbuss", t).wobble)))).toBeGreaterThan(0.3);
});

describe("a pose that is cut short", () => {
  const middle = poseOf("blunderbuss", 0.5);

  test("is whole while all of it is left and ready once none is", () => {
    expect(cutShort(middle, 1)).toEqual(middle);
    expect(cutShort(middle, 0)).toEqual(READY);
  });

  test("goes there evenly", () => {
    expect(cutShort(middle, 0.5).shut).toBeCloseTo(0.5);
    expect(cutShort(middle, 0.5).atBelt).toBeCloseTo(middle.atBelt / 2);
  });
});

describe("the time a reload takes", () => {
  const frame = 1 / 60;
  /** Steps a reload on by whole frames and returns the pose after the last. */
  const after = (reload: ReturnType<typeof createReload>, seconds: number, held: Weapon = "mortar"): Pose => {
    let pose = READY;
    for (let passed = 0; passed < seconds - 1e-9; passed += frame) pose = reload.step(frame, held, false);
    return pose;
  };

  test("is exactly the wait it was started with, so a quicker weapon is seen to be quicker", () => {
    const [slow, quick] = [createReload(), createReload()];
    slow.start("mortar", 1.4);
    quick.start("mortar", 1.0);

    expect(after(quick, 0.9)).not.toEqual(READY);
    expect(after(quick, 0.1 + frame)).toEqual(READY);
    expect(after(slow, 1.0)).not.toEqual(READY);
  });

  test("shows the same pose at the same share of any wait", () => {
    const [slow, quick] = [createReload(), createReload()];
    slow.start("crossbow", 0.6);
    quick.start("crossbow", 0.3);

    const [halfway, same] = [after(slow, 0.2, "crossbow").shut, after(quick, 0.1, "crossbow").shut];

    expect(halfway).toBeGreaterThan(0.1);
    expect(halfway).toBeLessThan(0.9);
    expect(halfway).toBeCloseTo(same, 2);
  });

  test("is nothing before the first shot", () => {
    expect(createReload().step(frame, "crossbow", false)).toEqual(READY);
  });

  test("ends in a few even steps when it is cut, and stays ended", () => {
    const reload = createReload();
    reload.start("blunderbuss", 1.1);
    const before = after(reload, 0.5, "blunderbuss");
    reload.cut();

    const steps = Array.from({ length: 12 }, () => reload.step(frame, "blunderbuss", false).shut);

    expect(before.shut).toBe(0);
    expect(steps[0]).toBeGreaterThan(0);
    expect(steps[0]).toBeLessThan(0.3);
    expect(steps.at(-1)).toBe(1);
    expect(after(reload, 0.3, "blunderbuss")).toEqual(READY);
  });

  test("is over at once for another weapon than the one that fired", () => {
    const reload = createReload();
    reload.start("mortar", 1.4);
    after(reload, 0.2);

    expect(reload.step(frame, "crossbow", false)).toEqual(READY);
    expect(reload.step(frame, "mortar", false)).toEqual(READY);
  });
});

describe("the wait a reload is played over", () => {
  const levels = (level: number) => ({ crossbow: level, mortar: level, blunderbuss: level });

  test("is the rules' own wait between shots for the level in hand", () => {
    for (const level of [1, 2, 3]) {
      expect(waitOf("crossbow", { weapons: levels(level) })).toBe(CROSSBOW.levels[level - 1]?.cooldown);
      expect(waitOf("mortar", { weapons: levels(level) })).toBe(MORTAR.levels[level - 1]?.cooldown);
      expect(waitOf("blunderbuss", { weapons: levels(level) })).toBe(BLUNDERBUSS.levels[level - 1]?.cooldown);
    }
    expect(waitOf("shooter", { weapons: levels(0) })).toBe(SHOOTER.cooldown);
  });

  test("follows what is fitted, so a rapid Seed Shooter's slide runs twice as fast", () => {
    expect(waitOf("shooter", { weapons: levels(0), fits: { shooter: "rapid" } })).toBe(SHOOTER.cooldown * BLUEPRINT_EFFECTS.rapid.cooldown);
  });

  test("follows quick hands, so the loading ends when the shorter wait does", () => {
    const quick = { ranks: { ...EMPTY_TREE.ranks, quickHands: 1 }, knacks: [] };

    expect(waitOf("crossbow", { weapons: levels(1), skills: [quick, EMPTY_TREE] })).toBeCloseTo(0.6, 9);
    expect(waitOf("crossbow", { weapons: levels(1), skills: [EMPTY_TREE, quick] })).toBe(CROSSBOW.levels[0].cooldown);
  });

  test("is nothing for a weapon nobody has made", () => {
    expect(waitOf("mortar", { weapons: levels(0) })).toBe(0);
  });
});
