import { describe, expect, test } from "vitest";
import { squareAt, tileCenter } from "./field";
import { strikeEnemy } from "./hits";
import { slugSpeed } from "./phases";
import { stepWorld } from "./simulation";
import { EMPTY_TILE, distance, type Gun, type Player, type Slug, type World } from "./state";
import { aSlug, aStructure, bareFarm, playerIn, QUIET_NIGHT, run, testWorld } from "./testWorld";
import { KNOCKBACK, PLAYER_MAX_HP, SLUG, TICK_HZ, WALL, WELL } from "./tuning";

const SEED: Gun = { damage: 5, cooldown: 0.3, pierces: false, splash: 0, slowSeconds: 0 };
const BOLT: Gun = { ...SEED, damage: 12, pierces: true };
const away = { x: 11, z: -11 };
const carrot = { ...EMPTY_TILE, crop: "carrot", grown: 0, watered: false } as const;
const tomato = { ...EMPTY_TILE, crop: "tomato", grown: 0, watered: false } as const;

function night(slugs: readonly Slug[], one: Partial<Player> = away, tiles = bareFarm().tiles): World {
  return testWorld({ farm: { ...QUIET_NIGHT, slugs, tiles }, one, two: away });
}
const slugIn = (world: World): Slug => {
  const [slug] = world.farm.slugs;
  if (!slug) throw new Error("no slug");
  return slug;
};
/** Every tick of the next `seconds`. */
function film(start: World, seconds: number): readonly World[] {
  const frames = [start];
  for (let tick = 0; tick < seconds * TICK_HZ; tick += 1) frames.push(stepWorld({ ...(frames.at(-1) ?? start), events: [] }, 1 / TICK_HZ));
  return frames;
}
const last = (frames: readonly World[]): World => frames.at(-1) ?? testWorld();
const hit = (world: World, gun: Gun, slot: 0 | 1 | null = 0) =>
  ({ ...world, farm: strikeEnemy(world.farm, world.players, slugIn(world).id, { gun, angle: 0, slot }).farm });

describe("a slug", () => {
  test("crawls in pulses, but covers ground at its usual speed on average", () => {
    const frames = film(night([aSlug({ x: -10, z: 9 })], away, bareFarm().tiles.map((tile, index) => (index === 0 ? carrot : tile))), 4.4);
    const steps = frames.slice(1).map((frame, index) => distance(slugIn(frame), slugIn(frames[index] ?? frame)) * TICK_HZ);

    expect(Math.max(...steps)).toBeGreaterThan(slugSpeed(frames[0]?.farm ?? bareFarm()) * 1.6);
    expect(Math.min(...steps)).toBeLessThan(slugSpeed(frames[0]?.farm ?? bareFarm()) * 0.4);
    expect(steps.reduce((a, b) => a + b, 0) / steps.length).toBeCloseTo(slugSpeed(bareFarm()), 0);
  });

  test("goes for the crop it likes, even past a closer one", () => {
    const tiles = bareFarm().tiles.map((tile, index) => (index === 0 ? carrot : index === 5 ? tomato : tile));
    const start = night([aSlug({ ...tileCenter(0), x: tileCenter(0).x - 1, likes: "tomato" })], away, tiles);

    const later = run(start, 18);

    expect(later.farm.tiles[5]).toMatchObject({ crop: null });
    expect(later.farm.tiles[0]).toMatchObject({ crop: "carrot" });
  });

  test("when greedy, ignores a player right beside it", () => {
    const crop = tileCenter(0);
    const tiles = bareFarm().tiles.map((tile, index) => (index === 0 ? carrot : tile));
    const after = run(night([aSlug({ x: crop.x - 4, z: crop.z })], { x: crop.x - 4, z: crop.z + 1.5 }, tiles), 2);

    expect(playerIn(after, 0).hp).toBe(PLAYER_MAX_HP);
    expect(after.events.filter((event) => event.type === "windup")).toEqual([]);
  });

  test("when greedy, lunges at a player standing in its way to its crop", () => {
    const crop = tileCenter(0);
    const tiles = bareFarm().tiles.map((tile, index) => (index === 0 ? carrot : tile));
    const blocked = night([aSlug({ x: crop.x - 4, z: crop.z })], { x: crop.x - 2.8, z: crop.z }, tiles);

    expect(film(blocked, 2).flatMap((frame) => frame.events).filter((event) => event.type === "windup")).toHaveLength(1);
  });

  test("when bold, winds up, lunges its full length along a lane fixed early, then lies flat", () => {
    const frames = film(night([aSlug({ temper: "bold" })], { x: 2, z: 0 }), SLUG.windupSeconds + SLUG.lungeSeconds + 0.2);
    const acts = frames.map((frame) => slugIn(frame).act);

    expect(acts.filter((act) => act === "windup").length / TICK_HZ).toBeCloseTo(SLUG.windupSeconds, 1);
    expect(frames.flatMap((frame) => frame.events).map((event) => event.type)).toEqual(expect.arrayContaining(["windup", "lunged", "hurt"]));
    expect(slugIn(last(frames)).x).toBeCloseTo(SLUG.lungeMeters, 0);
    expect(acts.at(-1)).toBe("recover");
    expect(Math.abs(PLAYER_MAX_HP - playerIn(last(frames), 0).hp - SLUG.lungeDamage)).toBeLessThan(SLUG.lungeDamage / 4);
  });

  test("aims where a walking player will be when it lands, not where they are", () => {
    const walking = night([aSlug({ temper: "bold", act: "windup", since: 0 })], { x: 2, z: 0, velocity: { x: 0, z: 4 } });

    expect(slugIn(run(walking, 0.05)).angle).toBeGreaterThan(0.3);
  });

  test("misses a player who steps out of its lane after the aim is fixed", () => {
    const aimed = run(night([aSlug({ temper: "bold" })], { x: 2, z: 0 }), SLUG.aimSeconds + 0.05);
    const stepped = { ...aimed, players: aimed.players.map((each) => (each.slot === 0 ? { ...each, z: 1.6 } : each)) };

    const after = run(stepped, 0.6);

    expect(slugIn(after).angle).toBeCloseTo(0, 5);
    expect(playerIn(after, 0).hp).toBe(PLAYER_MAX_HP);
  });

  test("cannot hurt a player in the middle of a roll", () => {
    const lunging = night([aSlug({ act: "lunge", angle: 0 })], { x: 1, z: 0, roll: 1, input: { x: 0, z: 1 } });

    expect(playerIn(run(lunging, 0.2), 0).hp).toBe(PLAYER_MAX_HP);
  });

  test("is stunned out of its windup by a bolt, but not by a seed", () => {
    const winding = night([aSlug({ act: "windup", since: 0.3, temper: "bold" })]);

    expect(slugIn(hit(winding, SEED)).act).toBe("windup");
    expect(slugIn(hit(winding, BOLT)).act).toBe("hurt");
    expect(strikeEnemy(winding.farm, winding.players, 1, { gun: BOLT, angle: 0, slot: 0 }).events).toEqual([{ type: "interrupted", id: 1 }]);
  });

  test("stops eating for a moment when a player hits it, but keeps what it has eaten; turrets do not stop it", () => {
    const eating = night([aSlug({ act: "eat", meal: 3 })]);

    expect(slugIn(hit(eating, SEED))).toMatchObject({ act: "hurt", meal: 3 });
    expect(slugIn(hit(eating, SEED, null)).act).toBe("eat");
  });

  test("takes half again as much damage while it lies flat after a lunge", () => {
    expect(slugIn(hit(night([aSlug({ act: "recover" })]), SEED)).hp).toBe(SLUG.hp - SEED.damage * SLUG.recoverDamage);
  });

  test("when greedy, turns on whoever shoots it from close by, and not on someone far away", () => {
    const near = night([aSlug({ x: 3, z: 0 })], { x: 0, z: 0 });
    const far = night([aSlug({ x: 8, z: 0 })], { x: 0, z: 0 });

    expect(slugIn(hit(near, SEED)).foe).toBe(0);
    expect(slugIn(hit(far, SEED)).foe).toBeNull();
  });

  test("when shy, backs off to one side when hurt, then comes on again", () => {
    const shy = hit(night([aSlug({ temper: "shy", x: 0, z: 0 })], away, bareFarm().tiles.map((tile, index) => (index === 0 ? carrot : tile))), SEED);

    expect(slugIn(shy).act).toBe("retreat");
    const backed = run(shy, SLUG.retreatSeconds - 0.1);
    expect(distance(slugIn(backed), { x: 0, z: 0 })).toBeGreaterThan(1);
    expect(slugIn(run(backed, 0.3)).act).toBe("crawl");
  });

  test("is knocked back by each hit, harder by bolts, but never into the well", () => {
    expect(slugIn(hit(night([aSlug()]), SEED)).x).toBeCloseTo(KNOCKBACK.seed);
    expect(slugIn(hit(night([aSlug()]), BOLT)).x).toBeCloseTo(KNOCKBACK.bolt);
    const byWell = night([aSlug({ x: WELL.x - 0.9 - SLUG.clearance - 0.01, z: WELL.z })]);
    expect(slugIn(hit(byWell, BOLT)).x).toBeLessThan(WELL.x - 0.9 - SLUG.clearance + 1e-9);
  });

  test("lunges at a wall in its way until it breaks", () => {
    const crop = tileCenter(0);
    const square = squareAt({ x: crop.x, z: crop.z - 2.8 }) ?? 0;
    const tiles = bareFarm().tiles.map((tile, index) => (index === 0 ? carrot : tile));
    const start = night([aSlug({ x: crop.x, z: crop.z - 5 })], away, tiles);
    const walled = { ...start, farm: { ...start.farm, structures: [aStructure({ square })] } };

    const frames = film(walled, (WALL.hp / SLUG.wallDamage) * 2.5 + 3);

    expect(frames.flatMap((frame) => frame.events).filter((event) => event.type === "lunged").length).toBeGreaterThanOrEqual(WALL.hp / SLUG.wallDamage);
    expect(frames.at(-1)?.farm.structures).toEqual([]);
  });
});

