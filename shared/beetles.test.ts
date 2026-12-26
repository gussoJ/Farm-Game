import { describe, expect, test } from "vitest";
import { finishable, finishOff, strikeEnemy } from "./hits";
import { type Beetle, distance, type Gun, type Player, type World } from "./state";
import { aBeetle, aStructure, playerIn, QUIET_NIGHT, run, testWorld } from "./testWorld";
import { BEETLE, IRONBACK, PLAYER_MAX_HP, SHOOTER, TICK_HZ, WALL, WEAK_DAMAGE } from "./tuning";
import { ENTRANCES, squareAt, squareCenter } from "./world";

// In the far corner of the farm: players are kept on it, so one placed outside would be pushed in on the first tick.
const away = { x: 18, z: 15 };
const SEED: Gun = { damage: 4, cooldown: 0, pierces: false, splash: 0, slowSeconds: 0, poise: 2, armored: SHOOTER.armored };

function night(beetles: readonly Beetle[], one: Partial<Player> = away, farm: Partial<World["farm"]> = {}): World {
  return testWorld({ farm: { ...QUIET_NIGHT, beetles, ...farm }, one, two: away });
}
const beetleIn = (world: World): Beetle => {
  const [beetle] = world.farm.beetles;
  if (!beetle) throw new Error("no beetle");
  return beetle;
};
function film(start: World, seconds: number): readonly World[] {
  const frames: World[] = [];
  let now = start;
  for (let tick = 0; tick < Math.round(seconds * TICK_HZ); tick += 1) frames.push((now = run(now, 1 / TICK_HZ)));
  return frames;
}

describe("the beetle", () => {
  test("marches slowly toward a wall before a player standing as far away", () => {
    const square = squareAt({ x: -10, z: -6 }) ?? 0;
    const wall = squareCenter(square);
    const start = night([aBeetle({ x: 0, z: -6, since: 0 })], { x: 10, z: -6 }, { structures: [aStructure({ square })] });

    const after = run(start, 1);

    expect(distance(beetleIn(after), wall)).toBeLessThan(distance(beetleIn(start), wall));
    expect(distance(beetleIn(after), beetleIn(start))).toBeLessThanOrEqual(BEETLE.speed + 0.01);
  });

  test("scrapes the ground, then charges along a line fixed half a second in", () => {
    const start = night([aBeetle({ x: -6, z: -6, since: BEETLE.chargeRest })], { x: 0, z: -6 });

    const scraping = run(start, 0.05);
    const locked = run(scraping, BEETLE.lockSeconds + 0.05);
    const turned = run({ ...locked, players: locked.players.map((p) => (p.slot === 0 ? { ...p, z: -3 } : p)) }, 0.2);
    const charging = run(turned, BEETLE.scrapeSeconds - BEETLE.lockSeconds);

    expect(scraping.events.some((event) => event.type === "scraped")).toBe(true);
    expect(beetleIn(turned).angle).toBeCloseTo(beetleIn(locked).angle);
    expect(beetleIn(charging).act).toBe("charge");
  });

  test("a charge hurts a player in its way once and throws them two meters aside", () => {
    const start = night([aBeetle({ x: -6, z: -6, act: "charge", angle: 0 })], { x: -3, z: -6 });

    const after = run(start, 1);

    expect(playerIn(after, 0).hp).toBe(PLAYER_MAX_HP - BEETLE.chargeDamage);
    expect(Math.abs(playerIn(after, 0).z + 6)).toBeGreaterThan(BEETLE.chargeKnock - 0.3);
  });

  test("a charge into a rock turns it over for three seconds, belly up", () => {
    const start = night([aBeetle({ x: 6, z: 3, act: "charge", angle: 0 })]);

    const crashed = film(start, 1);
    const up = run(start, 1 + BEETLE.flippedSeconds + 0.1);

    expect(crashed.some((frame) => frame.events.some((event) => event.type === "crashed" && event.flipped))).toBe(true);
    expect(beetleIn(crashed[crashed.length - 1] ?? start).act).toBe("flipped");
    expect(beetleIn(up).act).toBe("march");
  });

  test("a charge into a wall turns it over and takes sixty from the wall", () => {
    const square = squareAt({ x: -4, z: -6 }) ?? 0;
    const start = night([aBeetle({ x: -9, z: squareCenter(square).z, act: "charge", angle: 0 })], away, { structures: [aStructure({ square })] });

    const after = run(start, 1);

    expect(after.farm.structures[0]?.hp).toBe(WALL.hp - BEETLE.wallDamage);
    expect(beetleIn(after).act).toBe("flipped");
  });

  test("whoever stands close for a second is slammed in a ring, and then its back is open", () => {
    const start = night([aBeetle({ x: -6, z: -6, since: 0 })], { x: -4.6, z: -6 });

    const frames = film(start, BEETLE.crowdSeconds + BEETLE.raiseSeconds + 0.2);
    const last = frames[frames.length - 1] ?? start;

    expect(frames.some((frame) => frame.events.some((event) => event.type === "raised"))).toBe(true);
    expect(playerIn(last, 0).hp).toBe(PLAYER_MAX_HP - BEETLE.slamDamage);
    expect(playerIn(last, 0).x).toBeGreaterThan(-4.6);
    expect(beetleIn(last).act).toBe("open");
  });

  test("staggered, it stands still", () => {
    const start = night([aBeetle({ x: -6, z: -6, staggered: 1, sinceHit: 0, poise: 45 })], { x: 0, z: -6 });

    expect(beetleIn(run(start, 0.8))).toMatchObject({ x: -6, z: -6, act: "march" });
  });
});

describe("its armor", () => {
  const facing = (angle: number) => night([aBeetle({ x: 0, z: -6, angle })]);
  const struck = (world: World, angle: number) => strikeEnemy(world.farm, world.players, 4, { gun: SEED, angle, slot: 0 });

  test("lets a tenth of a seed through in front and on the sides, and doubles it from behind", () => {
    expect(struck(facing(0), Math.PI).damage).toBeCloseTo(SEED.damage * SHOOTER.armored);
    expect(struck(facing(0), -Math.PI / 2).armored).toBe(true);
    expect(struck(facing(0), 0).damage).toBe(SEED.damage * WEAK_DAMAGE);
  });

  test("turned over, everything does double from anywhere, and a finishing blow is possible at once", () => {
    const flipped = night([aBeetle({ x: 0, z: -6, act: "flipped" })]);

    expect(struck(flipped, Math.PI).damage).toBe(SEED.damage * WEAK_DAMAGE);
    expect(finishable(flipped.farm, { x: 1, z: -6 })).toEqual({ enemy: "beetle", id: 4 });
  });

  test("a finishing blow takes seventy, and it gets up again if it had more", () => {
    const flipped = night([aBeetle({ x: 0, z: -6, act: "flipped" })]);

    const after = finishOff(flipped.farm, 4);

    expect(after.farm.beetles[0]).toMatchObject({ hp: BEETLE.hp - BEETLE.finishDamage, act: "march" });
  });
});

describe("Old Ironback", () => {
  test("charges three times in a row, and only the third turns him over", () => {
    const start = night([aBeetle({ x: -6, z: -14, act: "charge", angle: Math.PI / 2, elite: true, charges: 1, hp: IRONBACK.hp, maxHp: IRONBACK.hp })]);

    const frames = film(start, 8);
    const acts = frames.map((frame) => beetleIn(frame).act);
    const charges = acts.filter((act, index) => act === "charge" && acts[index - 1] !== "charge").length;

    // The one under way, and two more.
    expect(charges).toBe(3);
    expect(acts.indexOf("flipped")).toBeGreaterThan(acts.lastIndexOf("scrape"));
  });

  test("after a charge that hit nothing, turns for a moment and charges again, quicker than a first scrape", () => {
    const spent = BEETLE.chargeMeters / BEETLE.chargeSpeed;
    const start = night([aBeetle({ x: -6, z: -6, act: "charge", since: spent, elite: true, charges: 1, hp: IRONBACK.hp, maxHp: IRONBACK.hp })]);

    const acts = film(start, 1).map((frame) => beetleIn(frame).act);

    expect(acts.filter((act) => act === "scrape").length / TICK_HZ).toBeCloseTo(IRONBACK.turnSeconds, 1);
    expect(acts.at(-1)).toBe("charge");
  });

  test("digs in and throws five clods in a ring, with room to walk between", () => {
    const start = night([aBeetle({ x: -6, z: -6, act: "dig", elite: true, angle: 0 })], { x: -2, z: -6 });

    const after = run(start, IRONBACK.digSeconds + 0.05);
    const clods = after.farm.lobs.filter((lob) => lob.kind === "clod");
    const [first, second] = clods;

    expect(clods).toHaveLength(IRONBACK.clods);
    expect(first && second ? distance(first.to, second.to) : 0).toBeGreaterThan(IRONBACK.clodRadius * 2 + 1);
  });
});

describe("a beetle at a way in", () => {
  test.each(ENTRANCES.map((door) => [door.id, door] as const))("through %s, gets onto the farm to the turret inside", (_, door) => {
    const square = squareAt({ x: 0, z: 0 }) ?? 0;
    const start = night([aBeetle({ ...door.spawn, since: 0 })], away, { structures: [aStructure({ kind: "turret", square })] });

    const frames = film(start, 40);

    expect(frames.some((frame) => frame.farm.beetles.some((beetle) => distance(beetle, { x: 0, z: 0 }) < 8))).toBe(true);
  });
});
