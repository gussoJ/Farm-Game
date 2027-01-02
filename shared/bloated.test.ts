import { describe, expect, test } from "vitest";
import { finish } from "./actions";
import { swollen } from "./bloated";
import { bleedOut, strikeEnemy } from "./hits";
import { distance, type Farm, type GameEvent, type Gun, type Player, type Slug, type World } from "./state";
import { aCrow, aSlug, aStructure, playerIn, QUIET_NIGHT, run, testWorld } from "./testWorld";
import { BLOATED, GLUE_TRAP, PLAYER_MAX_HP, TICK_HZ, WALL } from "./tuning";
import { squareAt, squareCenter } from "./world";

const away = { x: 16, z: 15 };
const TICK = 1 / TICK_HZ;
const SEED: Gun = { damage: 4, cooldown: 0, pierces: false, splash: 0, slowSeconds: 0, poise: 2 };
const DEADLY: Gun = { ...SEED, damage: 99 };
const aBloated = (changes: Partial<Slug> = {}): Slug => ({ ...swollen(aSlug()), ...changes });
const night = (slugs: readonly Slug[], one: Partial<Player> = away, farm: Partial<Farm> = {}): World => testWorld({ farm: { ...QUIET_NIGHT, slugs, ...farm }, one, two: away });
const slugIn = (world: World, id = 1) => world.farm.slugs.find((each) => each.id === id);

function film(start: World, seconds: number): readonly World[] {
  const frames: World[] = [];
  let now = { ...start, events: [] as readonly GameEvent[] };
  for (let tick = 0; tick < Math.round(seconds * TICK_HZ); tick += 1) frames.push((now = { ...run({ ...now, events: [] }, TICK) }));
  return frames;
}
const said = (frames: readonly World[], type: GameEvent["type"]) => frames.flatMap(({ events }) => events.filter((event) => event.type === type));
const wallAt = (x: number, z: number, id = 3) => aStructure({ id, square: squareAt({ x, z }) ?? 0 });

describe("a bloated slug", () => {
  test("goes for whoever is nearest, a wall or a player, and passes crops by", () => {
    const wall = wallAt(-6, -6);
    const toWall = run(night([aBloated({ x: 0, z: -6 })], { x: 9, z: -6 }, { structures: [wall] }), 1);
    const toPlayer = run(night([aBloated({ x: 0, z: -6 })], { x: 5, z: -6 }, { structures: [wallAt(-9, -6)] }), 1);

    expect(slugIn(toWall)?.x).toBeLessThan(-0.3);
    expect(slugIn(toPlayer)?.x).toBeGreaterThan(0.3);
  });

  test("stops within reach of a player, says so once, and bursts after its whole swell", () => {
    const frames = film(night([aBloated({ x: 0, z: -6 })], { x: BLOATED.reach - 0.1, z: -6 }), BLOATED.swellSeconds + 0.2);
    const begun = frames.findIndex(({ events }) => events.some(({ type }) => type === "bloating"));
    const burst = frames.findIndex(({ events }) => events.some(({ type }) => type === "popped"));

    expect(said(frames, "bloating")).toMatchObject([{ id: 1, seconds: BLOATED.swellSeconds }]);
    expect((burst - begun) * TICK).toBeCloseTo(BLOATED.swellSeconds);
    expect(frames.slice(begun, burst).every((frame) => slugIn(frame)?.act === "windup" && slugIn(frame)?.x === 0)).toBe(true);
    expect(frames.at(-1)?.farm.slugs).toEqual([]);
    expect(said(frames, "killed")).toEqual([]);
  });

  test("hurts a player who stayed once, and throws them away from it", () => {
    const frames = film(night([aBloated({ x: 0, z: -6 })], { x: 1, z: -6 }), BLOATED.swellSeconds + 0.5);
    const last = playerIn(frames.at(-1) ?? night([]), 0);

    expect(said(frames, "hurt")).toMatchObject([{ slot: 0, by: 1, damage: BLOATED.playerDamage }]);
    expect(last.hp).toBe(PLAYER_MAX_HP - BLOATED.playerDamage);
    expect(last.x).toBeGreaterThan(1.5);
  });

  test("spares whoever walked out of its ring, and whoever is in a dodge", () => {
    const start = run(night([aBloated({ x: 0, z: -6, act: "windup", since: BLOATED.swellSeconds - 2 * TICK, angle: 0 })], { x: 2.6, z: -6 }), 0.5);
    const dodging = run(night([aBloated({ x: 0, z: -6, act: "windup", since: BLOATED.swellSeconds - 2 * TICK, angle: 0 })], { x: 1, z: -6, roll: 2, heading: { x: 0, z: 1 } } as Partial<Player>), 0.5);

    expect(playerIn(start, 0).hp).toBe(PLAYER_MAX_HP);
    expect(playerIn(dodging, 0).hp).toBe(PLAYER_MAX_HP);
  });

  test("breaks every plain wall its ring touches, so it is popped before it gets there; a builder's stronger one holds, and a turret is left as it was", () => {
    const strong = WALL.hp + 55;
    const [near, weak, far] = [{ ...wallAt(1.5, -6), hp: strong }, wallAt(0, -7.5, 4), wallAt(7, -6, 5)];
    const turret = aStructure({ id: 6, kind: "turret", make: "rattle", square: squareAt({ x: -1.4, z: -6 }) ?? 0 });
    const frames = film(night([aBloated({ x: 0, z: -6 })], away, { structures: [near, weak, far, turret] }), BLOATED.swellSeconds + 0.2);
    const left = frames.at(-1)?.farm.structures ?? [];

    expect(left.map(({ id, hp, cooldown }) => [id, hp, cooldown])).toEqual([[3, strong - BLOATED.wallDamage, 0], [5, WALL.hp, 0], [6, WALL.hp, 0]]);
    expect(said(frames, "broken")).toEqual([{ type: "broken", square: weak.square }]);
  });

  test("hurts and throws the other pests around it when it bursts by itself", () => {
    const frames = film(night([aBloated({ x: 0, z: -6 }), aSlug({ id: 2, x: -1, z: -6, act: "recover" })], { x: 1, z: -6 }), BLOATED.swellSeconds + 0.1);

    expect(said(frames, "hit").filter((event) => "slot" in event && event.slot === null)).toMatchObject([{ id: 2 }]);
  });

  test("never winds up a lunge, eats or leaves, and keeps no other slug from its lunge", () => {
    const pack = [aBloated({ x: 0, z: -6 }), aBloated({ id: 4, x: 0.4, z: -5.4 }), aSlug({ id: 2, x: -2, z: -6, temper: "bold", lunges: true })];
    const frames = film(night(pack, { x: 1, z: -6 }), 0.5);

    expect(said(frames, "windup")).toMatchObject([{ id: 2 }]);
  });

  test("stays slowed in glue", () => {
    const trap = aStructure({ kind: "glueTrap", square: squareAt({ x: 0, z: -6 }) ?? 0, hp: 3 });
    const start = { ...squareCenter(trap.square) };
    const world = night([aBloated(start)], { x: start.x + 9, z: start.z }, { structures: [trap] });
    const plain = night([aBloated(start)], { x: start.x + 9, z: start.z });
    const meters = (from: World) => distance(slugIn(run(from, 1)) ?? start, start);

    expect(GLUE_TRAP.slowSeconds).toBeGreaterThan(1);
    expect(meters(world)).toBeLessThan(meters(plain) * 0.7);
  });
});

describe("a bloated slug killed by a hit", () => {
  const pack = [aBloated(), aSlug({ id: 2, x: 1 }), aSlug({ id: 3, x: -1.5, hp: 20 }), aSlug({ id: 4, x: BLOATED.radius + 0.5 })];
  const shot = (slugs: readonly Slug[], farm: Partial<Farm> = {}, slot: 0 | null = 0) => strikeEnemy(night(slugs, { x: 0.5, z: 0 }, farm).farm, [], 1, { gun: DEADLY, angle: 0, slot });

  test("bursts where it is: pests in its ring are hurt and thrown outward, for whoever shot it", () => {
    const { farm, events } = shot(pack);

    expect(farm.slugs.map(({ id, hp }) => [id, hp])).toEqual([[2, 52 - BLOATED.pestDamage], [4, 52]]);
    expect(farm.slugs[0]?.x).toBeGreaterThan(1.3);
    expect(events).toMatchObject([{ type: "popped", id: 1 }, { type: "hit", id: 2, slot: 0 }, { type: "killed", id: 3, slot: 0 }]);
  });

  test("hurts no player and no wall, swelling or not", () => {
    for (const act of ["crawl", "windup"] as const) {
      const start = night([aBloated({ act })], { x: 0.5, z: 0 }, { structures: [wallAt(1.5, 0)] });
      const { farm } = strikeEnemy(start.farm, [], 1, { gun: DEADLY, angle: 0, slot: 0 });
      const after = run({ ...start, farm }, 0.5);

      expect([playerIn(after, 0).hp, after.farm.structures[0]?.hp]).toEqual([PLAYER_MAX_HP, WALL.hp]);
    }
  });

  test("sets off another one beside it, and each pest dies once", () => {
    const { farm, events } = shot([aBloated(), aBloated({ id: 2, x: 1 }), aSlug({ id: 3, x: 1.5, hp: 30 })]);

    expect(farm.slugs).toEqual([]);
    expect(events.filter(({ type }) => type === "popped")).toHaveLength(2);
    expect(events.flatMap((event) => (event.type === "killed" ? [event.id] : []))).toEqual([2, 3]);
  });

  test("reaches a crow that is low and none that is high", () => {
    const { farm } = shot([aBloated()], { crows: [aCrow({ id: 7, height: 0.5 }), aCrow({ id: 8, height: 8 })] });

    expect(farm.crows.map(({ id }) => id)).toEqual([8]);
  });

  test("a burst shell that also reached its neighbor kills that one once", () => {
    const shell = { x: 0, z: 0, from: { x: -5, z: 0 }, slot: 0 as const, gun: { ...DEADLY, splash: 2 }, angle: 0, speed: 0, seconds: 0, struck: [] };
    const after = run({ ...night([aBloated(), aSlug({ id: 2, x: 1, hp: 20 })]), shots: [shell] }, TICK);

    expect(after.events.flatMap((event) => (event.type === "killed" ? [event.id] : [])).sort()).toEqual([1, 2]);
  });

  test("bleeding to death it bursts, and a neighbor bleeding beside it dies once", () => {
    const wound = { by: 0 as const, until: 0 };
    const { farm } = night([aBloated({ hp: 1, bleeding: wound }), aSlug({ id: 2, x: 1, hp: BLOATED.pestDamage, bleeding: wound })], away, { secondsLeft: 100 });
    const { farm: after, events } = bleedOut(farm, 1);

    expect(after.slugs).toEqual([]);
    expect(events.flatMap((event) => (event.type === "killed" ? [event.id] : []))).toEqual([2, 1].sort());
  });

  test("kicked, it bursts at the boot and only the pests feel it", () => {
    const start = night([aBloated({ staggered: 1 }), aSlug({ id: 2, x: 1 })], { x: -1, z: 0 });
    const player = playerIn(start, 0);
    const after = finish(start, player, "slug", 1);

    expect(slugIn(after, 2)?.hp).toBe(52 - BLOATED.pestDamage);
    expect(playerIn(after, 0).hp).toBe(PLAYER_MAX_HP);
    expect(after.events.map(({ type }) => type)).toEqual(expect.arrayContaining(["finish", "killed", "popped"]));
  });

  test("a bolt or a burst breaks off its swell, and it must start over", () => {
    const { farm, events } = strikeEnemy(night([aBloated({ act: "windup", since: 1 })]).farm, [], 1, { gun: { ...SEED, pierces: true }, angle: 0, slot: 0 });

    expect(events).toEqual([{ type: "interrupted", id: 1 }]);
    expect(farm.slugs[0]).toMatchObject({ act: "hurt", since: 0 });
  });
});
