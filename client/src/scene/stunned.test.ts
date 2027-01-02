import { describe, expect, test } from "vitest";
import { BEETLE, FINISH, POISE, SPRINT_SPEED } from "../../../shared/tuning";
import { NO_PHASE2 } from "./phase2";
import { kickable, stunFlash, stunMarks, stunnedOf } from "./stunned";

const pest = { x: 2, z: 3, left: 0.5, seconds: 0.9, above: 1 };
const runner = (x: number, z = 3) => ({ x, z, pace: SPRINT_SPEED });
const kinds = (marks: ReturnType<typeof stunMarks>) => marks.map(({ kind }) => kind);

test("a stunned pest gets a ring as wide as the boot reaches, three stars, and a boot mark for whoever can still run to it", () => {
  const marks = stunMarks([pest], runner(6), 0);
  const [ring] = marks;

  expect(kinds(marks)).toEqual(["ring", "star", "star", "star", "boot"]);
  expect(ring).toMatchObject({ x: 2, z: 3, size: FINISH.reach * 2, gold: false });
});

test("inside the ring it turns gold, and the boot mark gives way to the prompt", () => {
  const marks = stunMarks([pest], runner(2 + FINISH.reach - 0.1), 0);

  expect(kinds(marks)).toEqual(["ring", "star", "star", "star"]);
  expect(marks.every(({ gold }) => gold)).toBe(true);
});

test("someone who is down, or not there, can kick nothing, so no boot is shown", () => {
  expect(kinds(stunMarks([pest], null, 0))).toEqual(["ring", "star", "star", "star"]);
});

describe("which stunned pest the boot is shown over", () => {
  /** As far off as a runner covers in the pest's last `seconds`, plus the reach of the kick. */
  const asFarAs = (seconds: number) => pest.x + FINISH.reach + SPRINT_SPEED * seconds;

  test("one that can be reached before it wakes, and none that cannot", () => {
    expect(kickable([pest], runner(asFarAs(0.3)))).toBe(pest);
    expect(kickable([pest], runner(asFarAs(0.95)))).toBeUndefined();
  });

  test("the time to see it and turn counts too, and so does a slow weapon in hand", () => {
    expect(kickable([pest], runner(asFarAs(0.85)))).toBeUndefined();
    expect(kickable([pest], { ...runner(asFarAs(0.5)), pace: SPRINT_SPEED / 2 })).toBeUndefined();
  });

  test("not one behind a wall, however near", () => {
    const wall = { x: 4.5, z: 3, halfWidth: 0.7, halfDepth: 0.7 };

    expect(kickable([pest], runner(6), [wall])).toBeUndefined();
    expect(kickable([pest], runner(6), [{ ...wall, z: 6 }])).toBe(pest);
    expect(kinds(stunMarks([pest], runner(6), 0, [wall]))).not.toContain("boot");
  });

  test("only the nearest of several, so their marks do not pile up", () => {
    const near = { ...pest, x: 3 };
    const marks = stunMarks([pest, near, { ...pest, z: 4 }], runner(6), 0);

    expect(marks.filter(({ kind }) => kind === "boot").map(({ x }) => x)).toEqual([3]);
  });

  test("none while the nearest is already in reach, for that one has the prompt", () => {
    expect(kinds(stunMarks([{ ...pest, x: 6.5 }, pest], runner(6), 0))).not.toContain("boot");
  });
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

describe("several stunned pests lying together", () => {
  /** Four at a gate, a meter apart. The third is the nearest to someone coming from the right. */
  const heap = [{ ...pest, x: 1 }, { ...pest, x: 2, z: 4 }, { ...pest, x: 3 }, { ...pest, x: 2, z: 2 }];
  const of = (marks: ReturnType<typeof stunMarks>, kind: string) => marks.filter((mark) => mark.kind === kind);

  test("only the one to kick has the ring and the boot; each other has small stars, so it still reads as stunned", () => {
    const marks = stunMarks(heap, runner(6), 0);
    const sizes = [...new Set(of(marks, "star").map(({ size }) => size))].sort();

    expect(of(marks, "ring").map(({ x }) => x)).toEqual([3]);
    expect(of(marks, "boot").map(({ x }) => x)).toEqual([3]);
    expect(of(marks, "star")).toHaveLength(12);
    expect(sizes).toHaveLength(2);
    expect(of(marks, "star").filter(({ size }) => size === sizes[1])).toHaveLength(3);
  });

  test("standing among them, only that one's marks turn gold, as the prompt is only its", () => {
    const marks = stunMarks(heap, runner(4), 0);

    expect(of(marks, "ring")).toEqual([expect.objectContaining({ x: 3, gold: true })]);
    expect(of(marks, "star").filter(({ gold }) => gold)).toHaveLength(3);
  });

  test("with nobody near enough to kick, the heap still has one ring: on the pest nearest to this player, and with no boot", () => {
    const marks = [null, runner(40), runner(-40)].map((self) => stunMarks(heap, self, 0));

    expect(marks.map((each) => of(each, "ring").map(({ x }) => x))).toEqual([[1], [3], [1]]);
    expect(marks.flatMap((each) => of(each, "boot"))).toEqual([]);
  });

  test("the ring stays on the nearest pest when the stagger runs too low for this player to get there", () => {
    const waking = heap.map((each) => ({ ...each, seconds: 0.2 }));

    const before = stunMarks(heap, runner(6), 0);
    const after = stunMarks(waking, runner(6), 0);

    expect(of(before, "ring").map(({ x }) => x)).toEqual([3]);
    expect(of(after, "ring").map(({ x }) => x)).toEqual([3]);
    expect(of(after, "boot")).toEqual([]);
  });

  test("one lying apart from the heap keeps a ring of its own", () => {
    const apart = { ...pest, x: 3 + FINISH.reach * 2 + 0.5 };

    expect(of(stunMarks([...heap, apart], runner(2.8), 0), "ring").map(({ x }) => x)).toEqual([3, apart.x]);
  });
});

test("whatever the boot can finish is stunned: a staggered slug, beetle, spitter or harvester pest, and a beetle on its back", () => {
  const slug = { id: 1, x: 1, z: 1, staggered: POISE.stagger / 2, temper: "greedy" as const };
  const calm = { id: 2, x: 2, z: 2, temper: "bold" as const };
  const enemy = { hp: 5, maxHp: 9, poise: 1, maxPoise: 9, angle: 0 };
  const beetles = [
    { ...enemy, id: 3, x: 3, z: 3, act: "staggered" as const, since: POISE.stagger * 0.75, elite: false },
    { ...enemy, id: 4, x: 4, z: 4, act: "flipped" as const, since: BEETLE.flippedSeconds / 2, elite: true },
    { ...enemy, id: 5, x: 5, z: 5, act: "march" as const, since: 1, elite: false },
  ];
  const spitters = [{ ...enemy, id: 6, x: 6, z: 6, act: "staggered" as const, since: 0 }];

  const harvesters = [{ ...enemy, id: 7, x: 7, z: 7, act: "staggered" as const, since: 0, loot: null }];

  const stunned = stunnedOf([slug, calm], { ...NO_PHASE2, beetles, spitters, harvesters });

  expect(stunned.map(({ x }) => x)).toEqual([1, 3, 4, 6, 7]);
  expect(stunned.map(({ left }) => Math.round(left * 100))).toEqual([50, 25, 50, 100, 100]);
  expect(stunned.map(({ seconds }) => seconds)).toEqual([POISE.stagger / 2, POISE.stagger / 4, BEETLE.flippedSeconds / 2, POISE.stagger, POISE.stagger].map((each): unknown => expect.closeTo(each)));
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

test("a mole pushed up out of its mound can be kicked like the others, and one that only blinks cannot", () => {
  const mole = { id: 1, x: 2, z: 3, angle: 0, hp: 50, maxHp: 50, poise: 16, maxPoise: 16, goal: null, since: 0.5 };

  expect(stunnedOf([], { ...NO_PHASE2, moles: [{ ...mole, act: "staggered" }, { ...mole, id: 2, act: "blink" }] })).toMatchObject([{ x: 2, z: 3, seconds: POISE.stagger - 0.5 }]);
});
