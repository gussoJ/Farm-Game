import { expect, test } from "vitest";
import { BEETLE, FINISH, POISE } from "../../../shared/tuning";
import { NO_PHASE2 } from "./phase2";
import { stunFlash, stunMarks, stunnedOf } from "./stunned";

const pest = { x: 2, z: 3, left: 0.5, above: 1 };
const kinds = (marks: ReturnType<typeof stunMarks>) => marks.map(({ kind }) => kind);

test("a stunned pest gets a ring as wide as the boot reaches, three stars, and a boot mark for whoever is out of reach", () => {
  const marks = stunMarks([pest], { x: 9, z: 3 }, 0);
  const [ring] = marks;

  expect(kinds(marks)).toEqual(["ring", "star", "star", "star", "boot"]);
  expect(ring).toMatchObject({ x: 2, z: 3, size: FINISH.reach * 2, gold: false });
});

test("inside the ring it turns gold, and the boot mark gives way to the prompt", () => {
  const marks = stunMarks([pest], { x: 2 + FINISH.reach - 0.1, z: 3 }, 0);

  expect(kinds(marks)).toEqual(["ring", "star", "star", "star"]);
  expect(marks.every(({ gold }) => gold)).toBe(true);
});

test("someone who is down, or not there, is in no pest's reach", () => {
  expect(kinds(stunMarks([pest], null, 0))).toContain("boot");
});

test("the ring drains as the stagger runs out", () => {
  const [full] = stunMarks([{ ...pest, left: 1 }], null, 0);
  const [late] = stunMarks([{ ...pest, left: 0.2 }], null, 0);

  expect(full?.look).toBe(1);
  expect(late?.look).toBeCloseTo(0.2);
});

test("the three stars go round over its head, evenly apart", () => {
  const stars = (clock: number) => stunMarks([pest], null, clock).filter(({ kind }) => kind === "star");
  const [a, b, c] = stars(0);
  const [later] = stars(0.3);
  const away = (one: { x: number; z: number } | undefined, other: { x: number; z: number } | undefined) => Math.hypot((one?.x ?? 0) - (other?.x ?? 0), (one?.z ?? 0) - (other?.z ?? 0));

  expect(away(a, b)).toBeCloseTo(away(b, c));
  expect(away(a, b)).toBeCloseTo(away(c, a));
  expect(away(a, later)).toBeGreaterThan(0.1);
  expect(a?.y).toBeGreaterThan(pest.above - 0.2);
});

test("two stunned pests each have a ring and stars of their own", () => {
  const marks = stunMarks([pest, { ...pest, x: 8 }], null, 0);

  expect(marks.filter(({ kind }) => kind === "ring").map(({ x }) => x)).toEqual([2, 8]);
  expect(marks.filter(({ kind }) => kind === "star")).toHaveLength(6);
});

test("whatever the boot can finish is stunned: a staggered slug, beetle or spitter, and a beetle on its back", () => {
  const slug = { id: 1, x: 1, z: 1, staggered: POISE.stagger / 2, temper: "greedy" as const };
  const calm = { id: 2, x: 2, z: 2, temper: "bold" as const };
  const enemy = { hp: 5, maxHp: 9, poise: 1, maxPoise: 9, angle: 0 };
  const beetles = [
    { ...enemy, id: 3, x: 3, z: 3, act: "staggered" as const, since: POISE.stagger * 0.75, elite: false },
    { ...enemy, id: 4, x: 4, z: 4, act: "flipped" as const, since: BEETLE.flippedSeconds / 2, elite: true },
    { ...enemy, id: 5, x: 5, z: 5, act: "march" as const, since: 1, elite: false },
  ];
  const spitters = [{ ...enemy, id: 6, x: 6, z: 6, act: "staggered" as const, since: 0 }];

  const stunned = stunnedOf([slug, calm], { ...NO_PHASE2, beetles, spitters });

  expect(stunned.map(({ x }) => x)).toEqual([1, 3, 4, 6]);
  expect(stunned.map(({ left }) => Math.round(left * 100))).toEqual([50, 25, 50, 100]);
  expect(stunned[2]?.above).toBeGreaterThan(stunned[1]?.above ?? 0);
});

test("a stunned pest flashes, never fully dark and never faster than three times a second", () => {
  const levels = Array.from({ length: 600 }, (_, frame) => stunFlash(frame / 600));
  const risings = levels.filter((level, index) => level >= 0.6 && (levels[index - 1] ?? 1) < 0.6).length;

  expect(Math.min(...levels)).toBeGreaterThan(0.1);
  expect(Math.max(...levels)).toBeCloseTo(1, 1);
  expect(risings).toBeGreaterThanOrEqual(2);
  expect(risings).toBeLessThanOrEqual(3);
});
