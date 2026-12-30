import { describe, expect, test } from "vitest";
import { squareAt, tileCenter } from "./field";
import { applyAction } from "./actions";
import { strikeEnemy } from "./hits";
import { slugSpeed } from "./phases";
import { preyOf, strikeOf } from "./slugs";
import { planNight, spawnSlugs } from "./nights";
import { stepWorld } from "./simulation";
import { EMPTY_TILE, distance, type Gun, type NightKind, type Player, type Slug, type World } from "./state";
import { aSlug, aStructure, bareFarm, playerIn, QUIET_NIGHT, run, testWorld } from "./testWorld";
import { isInside } from "./movement";
import { KNOCKBACK, LEAP, OBSTACLES, PLAYER_MAX_HP, SLUG, TICK_HZ, WALL, WEAK_DAMAGE, WELL } from "./tuning";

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

/** Screen time between a server tick and a person seeing it: two ticks of smoothing. */
const SHOWN_LATE_TICKS = 2;
/** How quickly a watchful person acts once the lane is fixed on their screen. */
const REACTION = 0.25;

/**
 * A person `lag` ticks behind the server watches a bold slug wind up `away` meters off, waits for its lane to be fixed,
 * then rolls or walks sideways. Returns the health they lost.
 */
function dodgeOverLag(lag: number, how: "roll" | "move", away: number): number {
  const start = night([aSlug({ temper: "bold" })], { x: away, z: 0, lag, lagWanted: lag });
  const frames = [start];
  let acted = false;
  for (let tick = 1; tick <= 2 * TICK_HZ; tick += 1) {
    let now: World = { ...(frames.at(-1) ?? start), events: [] };
    const seen = frames[Math.max(0, frames.length - 1 - lag - SHOWN_LATE_TICKS)]?.farm.slugs[0];
    const fixedFor = seen && seen.act === "windup" ? seen.since - SLUG.aimSeconds : -1;
    if (!acted && fixedFor >= REACTION) {
      acted = true;
      now = applyAction(now, 0, { type: how, x: 0, z: 1, seq: 1 });
    }
    frames.push(stepWorld(now, 1 / TICK_HZ));
  }
  return PLAYER_MAX_HP - playerIn(frames.at(-1) ?? start, 0).hp;
}

describe("dodging a lunge", () => {
  test.each([2, 4])("works for a person %i ticks behind who rolls a quarter second after the lane is fixed, even up close", (lag) => {
    expect(dodgeOverLag(lag, "roll", 1.5)).toBe(0);
    expect(dodgeOverLag(lag, "roll", 3)).toBe(0);
  });

  test.each([2, 4])("works for a person %i ticks behind who walks sideways out of the fixed lane from a few meters off", (lag) => {
    expect(dodgeOverLag(lag, "move", 3)).toBe(0);
  });
});

describe("a fight around one player", () => {
  const ring = (count: number) =>
    Array.from({ length: count }, (_, index) => aSlug({ id: index + 1, temper: "bold", x: 2.5 * Math.cos(index * 1.5), z: 2.5 * Math.sin(index * 1.5) }));
  const mostAtOnce = (frames: readonly World[]) =>
    Math.max(...frames.map(({ farm }) => farm.slugs.filter(({ act }) => act === "windup" || act === "lunge").length));

  test("has at most two slugs winding up or lunging at the player at the same time; the rest circle", () => {
    const frames = film(night(ring(4), { x: 0, z: 0, roll: 1, safe: 1000 }), 6);

    expect(mostAtOnce(frames)).toBe(2);
    expect(distance(slugIn(last(frames)), frames[0] ? slugIn(frames[0]) : slugIn(last(frames)))).toBeGreaterThan(0.3);
  });

  test("on a hunt has them lunge one after another", () => {
    const hunt = night(ring(3), { x: 0, z: 0, safe: 1000 });
    const [tonight] = planNight({ ...hunt.farm, day: 5, tonight: { kind: "siege", waves: [], next: 0, countdown: 0 } });
    const frames = film({ ...hunt, farm: { ...hunt.farm, day: 5, tonight: { ...tonight, kind: "hunt" } } }, 6);

    expect(mostAtOnce(frames)).toBe(1);
  });
});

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

  test("when bold, winds up, leaps its full length along a lane fixed early, then lies flat", () => {
    const frames = film(night([aSlug({ temper: "bold" })], { x: 2, z: 0 }), SLUG.windupSeconds + LEAP.seconds + 0.2);
    const acts = frames.map((frame) => slugIn(frame).act);

    expect(acts.filter((act) => act === "windup").length / TICK_HZ).toBeCloseTo(SLUG.windupSeconds, 1);
    expect(frames.flatMap((frame) => frame.events).map((event) => event.type)).toEqual(expect.arrayContaining(["windup", "lunged", "hurt"]));
    expect(slugIn(last(frames)).x).toBeCloseTo(LEAP.meters, 0);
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

  test("stops eating when a player hits it and loses what it has eaten; turrets do not stop it", () => {
    const eating = night([aSlug({ act: "eat", meal: 3 })]);

    expect(slugIn(hit(eating, SEED))).toMatchObject({ act: "hurt", meal: 0 });
    expect(slugIn(hit(eating, SEED, null))).toMatchObject({ act: "eat", meal: 3 });
  });

  test("takes half again as much damage while it lies flat after a lunge", () => {
    expect(slugIn(hit(night([aSlug({ act: "recover" })]), SEED)).hp).toBe(SLUG.hp - SEED.damage * WEAK_DAMAGE);
  });

  test("when greedy, turns on whoever shoots it from closer than its crop, and keeps to a crop closer than them", () => {
    const crop = tileCenter(0);
    const tiles = bareFarm().tiles.map((tile, index) => (index === 0 ? carrot : tile));
    const near = night([aSlug({ x: crop.x + 6, z: crop.z })], { x: crop.x + 8, z: crop.z }, tiles);
    const far = night([aSlug({ x: crop.x + 1, z: crop.z })], { x: crop.x + 9, z: crop.z }, tiles);
    const scene = (world: World) => ({ standing: world.players, rivals: [] });

    const shotNear = hit(near, SEED);
    const shotFar = hit(far, SEED);

    expect(slugIn(shotNear).foe).toBe(0);
    expect(preyOf(shotNear.farm, slugIn(shotNear), scene(shotNear))?.slot).toBe(0);
    expect(preyOf(shotFar.farm, slugIn(shotFar), scene(shotFar))).toBeUndefined();
    expect(preyOf(near.farm, slugIn(near), scene(near))).toBeUndefined();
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

  test("when bold, leaps at a player from five and a half meters, with a lane as long as the leap", () => {
    const start = night([aSlug({ x: -5.3, z: 0, temper: "bold" })], { x: 0, z: 0 });

    const frames = film(start, SLUG.windupSeconds + LEAP.seconds + 0.1);
    const windup = frames.flatMap((frame) => frame.events).find((event) => event.type === "windup");

    expect(windup).toMatchObject({ meters: LEAP.meters });
    expect(Math.min(...frames.map((frame) => playerIn(frame, 0).hp))).toBe(PLAYER_MAX_HP - SLUG.lungeDamage);
  });

  test("when bold and it missed, from day four leaps once more after a quicker windup, and no third time", () => {
    const missed = () => night([aSlug({ x: -1, z: 0, temper: "bold", act: "lunge", since: LEAP.seconds, angle: Math.PI })], { x: 3, z: 0, safe: 100 });
    const onDay = (day: number) => {
      const world = missed();
      return { ...world, farm: { ...world.farm, day } };
    };

    const late = run(onDay(4), 0.1);
    const early = run(onDay(3), 0.1);
    const second = run({ ...late, farm: { ...late.farm, slugs: late.farm.slugs.map((s) => ({ ...s, act: "lunge" as const, since: LEAP.seconds })) } }, 0.1);

    expect(slugIn(late)).toMatchObject({ act: "windup", again: true });
    expect(slugIn(early).act).toBe("recover");
    expect(slugIn(second).act).toBe("recover");
  });

  test("staggered, stands still and does nothing until it wears off", () => {
    const start = night([aSlug({ x: 2, z: 0, temper: "bold", staggered: 1, sinceHit: 0, poise: 12 })], { x: 0, z: 0 });

    const still = run(start, 0.9);
    const after = run(start, 1.5);

    expect(slugIn(still)).toMatchObject({ x: 2, z: 0, act: "crawl" });
    expect(slugIn(after).act).not.toBe("crawl");
  });

  test("brushing against hay, still cannot lunge into it", () => {
    const start = night([aSlug({ x: 0.39, z: 4.18, act: "lunge", since: 0.1, angle: -1.95 })], away);

    const frames = film(start, SLUG.lungeSeconds);

    expect(frames.some((frame) => OBSTACLES.some((box) => isInside(slugIn(frame), box, 0)))).toBe(false);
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


describe("each kind of night", () => {
  const on = (world: World, kind: NightKind): World => ({ ...world, farm: { ...world.farm, day: Math.max(2, world.farm.day), tonight: { kind, waves: [], next: 0, countdown: 0 } } });

  test("a swarm's slugs are quick and fall to two seeds", () => {
    const tiles = bareFarm().tiles.map((tile, index) => (index === 0 ? carrot : tile));
    const empty = on(night([], away, tiles), "swarm");
    const swarm = { ...empty, farm: spawnSlugs(empty.farm, { from: ["north"], slugs: ["greedy"], crows: 0, after: 0 }) };
    const slug = slugIn(swarm);

    expect(slug.hp).toBeLessThanOrEqual(2 * SEED.damage);
    const crawled = (world: World) => distance(slugIn(run(world, 4)), slugIn(world));
    expect(crawled(swarm)).toBeGreaterThan(crawled(on(swarm, "pincer")) * 1.2);
  });

  test("day one has no twist: its slugs are the usual slow sturdy kind, so the lunge can be learned", () => {
    const swarm = on(night([], away), "swarm");
    const empty = { ...swarm, farm: { ...swarm.farm, day: 1 } };
    const slug = slugIn({ ...empty, farm: spawnSlugs(empty.farm, { from: ["north"], slugs: ["bold"], crows: 0, after: 0 }) });

    expect(slug.hp).toBeGreaterThan(2 * SEED.damage);
  });

  test("a siege's slugs ignore a player in their way and go for what was built", () => {
    const crop = tileCenter(0);
    const tiles = bareFarm().tiles.map((tile, index) => (index === 0 ? carrot : tile));
    const square = squareAt({ x: crop.x, z: crop.z - 2.8 }) ?? 0;
    const start = on(night([aSlug({ x: crop.x - 6, z: crop.z - 5 })], { x: crop.x - 4.5, z: crop.z - 5 }, tiles), "siege");
    const walled = { ...start, farm: { ...start.farm, structures: [aStructure({ square })] } };

    const frames = film(walled, 20);

    expect(playerIn(last(frames), 0).hp).toBe(PLAYER_MAX_HP);
    expect(last(frames).farm.structures[0]?.hp ?? 0).toBeLessThan(WALL.hp);
  });

  test("a siege's slugs with nothing built go for the crops nearest the kitchen", () => {
    const near = 1;
    const far = 36;
    const tiles = bareFarm().tiles.map((tile, index) => (index === near || index === far ? carrot : tile));
    const between = { x: (tileCenter(near).x + tileCenter(far).x) / 2, z: (tileCenter(near).z + tileCenter(far).z) / 2 };
    const siege = on(night([aSlug({ ...between, x: between.x + 0.5 })], away, tiles), "siege");

    const after = run(siege, 40);

    expect(after.farm.tiles[near]?.crop).toBeNull();
    expect(after.farm.tiles[far]?.crop).toBe("carrot");
  });
});

describe("a bold slug on day one", () => {
  test("lunges its short length instead of leaping, to teach the lane first", () => {
    expect(strikeOf({ temper: "bold", lunges: true }).meters).toBe(SLUG.lungeMeters);
    expect(strikeOf({ temper: "bold" }).meters).toBe(LEAP.meters);
  });
});
