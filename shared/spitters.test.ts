import { describe, expect, test } from "vitest";
import { strikeEnemy } from "./hits";
import { distance, type Gun, type Player, type Spitter, type World } from "./state";
import { aSpitter, aStructure, playerIn, QUIET_NIGHT, run, testWorld } from "./testWorld";
import { PLAYER_MAX_HP, PLAYER_SPEED, SPITTER, TICK_HZ, WEAK_DAMAGE } from "./tuning";
import { HOME_ONLY, squareAt, squareCenter } from "./world";

const away = { x: 30, z: 26 };
const SEED: Gun = { damage: 4, cooldown: 0, pierces: false, splash: 0, slowSeconds: 0, poise: 2 };
const BOLT: Gun = { ...SEED, damage: 9, pierces: true, poise: 9 };

function night(spitters: readonly Spitter[], one: Partial<Player> = away, farm: Partial<World["farm"]> = {}): World {
  return testWorld({ farm: { ...QUIET_NIGHT, spitters, ...farm }, one, two: away });
}
const spitterIn = (world: World): Spitter => {
  const [spitter] = world.farm.spitters;
  if (!spitter) throw new Error("no spitter");
  return spitter;
};
function film(start: World, seconds: number): readonly World[] {
  const frames: World[] = [];
  let now = start;
  for (let tick = 0; tick < Math.round(seconds * TICK_HZ); tick += 1) frames.push((now = run(now, 1 / TICK_HZ)));
  return frames;
}

describe("the spitter", () => {
  test("backs away from a player who comes close, slower than a player walks", () => {
    const start = night([aSpitter({ x: -6, z: -6 })], { x: -3, z: -6 });

    const after = run(start, 1);

    expect(spitterIn(after).x).toBeLessThan(-6);
    expect(spitterIn(after).x).toBeGreaterThan(-6 - PLAYER_SPEED);
    expect(spitterIn(after).act).toBe("back");
  });

  test("comes closer to a player far away, but not nearer than it likes", () => {
    const start = night([aSpitter({ x: -14, z: -6 })], { x: 0, z: -6 });

    const after = run(start, 8);

    expect(distance(spitterIn(after), playerIn(after, 0))).toBeLessThan(14);
    expect(distance(spitterIn(after), playerIn(after, 0))).toBeGreaterThanOrEqual(SPITTER.nearest - 0.5);
  });

  test("outside the fence comes in before it spits, so it is never a sniper in the dark", () => {
    const start = night([aSpitter({ x: 25, z: -9.6, since: SPITTER.spitRest })], { x: 17.5, z: -9.6 });

    const frames = film(start, 1);

    expect(frames.some((frame) => frame.events.some((event) => event.type === "swelled"))).toBe(false);
    expect(spitterIn(frames.at(-1) ?? start).x).toBeLessThan(25 - 0.5);
  });

  test("on land that was bought it is inside the fence, and spits from there", () => {
    const land = { ...HOME_ONLY, east: true };
    const start = night([aSpitter({ x: 26, z: -9.6, since: SPITTER.spitRest })], { x: 19, z: -9.6 }, { land });

    const frames = film(start, 1);

    expect(frames.some((frame) => frame.events.some((event) => event.type === "swelled"))).toBe(true);
  });

  test("swells, then spits a glob that lands where a walking player will be", () => {
    const start = night([aSpitter({ x: -7, z: -6, since: SPITTER.spitRest })], { x: 0, z: -6, input: { x: 0, z: 1 }, velocity: { x: 0, z: 2 } });

    const frames = film(start, SPITTER.swellSeconds + 0.1);
    const glob = frames[frames.length - 1]?.farm.lobs[0];

    expect(frames[0]?.events.some((event) => event.type === "swelled")).toBe(true);
    expect(glob?.kind).toBe("glob");
    expect(glob?.to.z).toBeGreaterThan(-6 + 0.5);
  });

  test("a glob hurts where it lands and leaves a puddle that slows walking", () => {
    const glob = { id: 9, kind: "glob", from: { x: -7, z: -6 }, to: { x: 0, z: -6 }, since: 0, seconds: SPITTER.flightSeconds, by: 5 } as const;
    const start = night([], { x: 0, z: -6 }, { lobs: [glob] });

    const landed = run(start, SPITTER.flightSeconds + 0.05);
    // The hit's knock is taken away, so only the walking is measured.
    const walking = (world: World): World => ({ ...world, players: world.players.map((p): Player => (p.slot === 0 ? { ...p, input: { x: 1, z: 0 }, safe: 0, knock: { x: 0, z: 0 } } : p)) });
    const dry = run(walking(start), 0.5);
    const wet = run(walking(landed), 0.5);

    expect(playerIn(landed, 0).hp).toBe(PLAYER_MAX_HP - SPITTER.globDamage);
    expect(landed.farm.patches[0]?.kind).toBe("spit");
    expect(playerIn(wet, 0).x - playerIn(landed, 0).x).toBeLessThan(playerIn(dry, 0).x - playerIn(start, 0).x);
    expect(run(landed, SPITTER.puddleSeconds).farm.patches).toHaveLength(0);
  });

  test("with no player near, spits at a turret and stops it for a while", () => {
    const square = squareAt({ x: -2, z: -6 }) ?? 0;
    const start = night([aSpitter({ x: -9, z: squareCenter(square).z, since: SPITTER.spitRest })], away, { structures: [aStructure({ kind: "turret", square, hp: 0 })] });

    const after = run(start, SPITTER.swellSeconds + SPITTER.flightSeconds + 0.2);

    expect(after.farm.structures[0]?.cooldown).toBeGreaterThan(SPITTER.jamSeconds - 0.5);
    expect(after.events.filter((event) => event.type === "jammed")).toEqual([{ type: "jammed", turret: start.farm.structures[0]?.id }]);
  });

  test.each(["back", "hurt"] as const)("is ready to spit at once when it comes out of %s", (act) => {
    const start = night([aSpitter({ x: -9, z: -6, act })], { x: 0, z: -6 });

    const frames = film(start, SPITTER.hurtSeconds + 0.2);

    expect(frames.some((frame) => frame.events.some((event) => event.type === "swelled"))).toBe(true);
  });

  test("with nobody in sight and no turret, comes looking for a player instead of waiting out the night", () => {
    const start = night([aSpitter({ x: -16, z: -10 })], { x: 12, z: 10 });
    const gap = (world: World) => distance(spitterIn(world), playerIn(world, 0));

    const after = run(start, 3);

    expect(gap(start)).toBeGreaterThan(SPITTER.sight);
    expect(gap(after)).toBeLessThan(gap(start) - 2);
  });

  test("its swelling throat is a weak point, and a bolt there stops the spit", () => {
    const swelling = night([aSpitter({ x: -6, z: -6, act: "swell" })]);

    const struck = strikeEnemy(swelling.farm, swelling.players, 5, { gun: BOLT, angle: 0, slot: 0 });

    expect(struck.damage).toBe(BOLT.damage * WEAK_DAMAGE);
    expect(struck.farm.spitters[0]?.act).toBe("hurt");
  });
});
