import { describe, expect, test } from "vitest";
import { applyAction, interactionFor } from "./actions";
import { plantedTiles } from "./enemies";
import { tileCenter } from "./field";
import { strikeEnemy } from "./hits";
import { isUp } from "./moles";
import { flyShots } from "./shots";
import { takings } from "./stealing";
import { distance, EMPTY_TILE, type Farm, type GameEvent, type Gun, type Mole, type MoleAct, type Player, type Shot, type Structure, type World } from "./state";
import { aMole, aStructure, bareFarm, playerIn, QUIET_NIGHT, run, testWorld } from "./testWorld";
import { CROSSBOW, MOLE, MORTAR, POISE, SHOOTER, SPITTER, STEALING, TICK_HZ, WALL, WEAK_DAMAGE } from "./tuning";
import { fireTurrets, TURRET_GUNS, type TurretMake } from "./turrets";
import { squareAt, squareCenter } from "./world";

const away = { x: 12, z: 10 };
const TICK = 1 / TICK_HZ;
const SEED: Gun = { damage: SHOOTER.damage, cooldown: 0, pierces: false, splash: 0, slowSeconds: 0, poise: SHOOTER.poise };
const BOLT: Gun = { ...SEED, damage: CROSSBOW.levels[0].damage, pierces: true, poise: CROSSBOW.poise };
const SHELL: Gun = { ...SEED, damage: 12, splash: MORTAR.levels[0].splash, poise: MORTAR.poise };

const planted = (...tiles: readonly number[]): Farm["tiles"] => bareFarm().tiles.map((_, tile) => (tiles.includes(tile) ? { ...EMPTY_TILE, crop: "carrot", grown: 1 } : EMPTY_TILE));
function night(moles: readonly Mole[], farm: Partial<Farm> = {}, one: Partial<Player> = away): World {
  // One still to come keeps the night from ending with the last mole.
  return testWorld({ farm: { ...QUIET_NIGHT, slugsToCome: 1, moles, tiles: planted(0, 11, 24, 40), ...farm }, one, two: away });
}
const moleIn = (world: World): Mole => {
  const [mole] = world.farm.moles;
  if (!mole) throw new Error("no mole");
  return mole;
};
const crops = (world: World): number => plantedTiles(world.farm).length;
/** Every tick of `seconds`. */
function film(start: World, seconds: number): readonly World[] {
  const frames: World[] = [];
  let now = start;
  for (let tick = 0; tick < Math.round(seconds * TICK_HZ); tick += 1) frames.push((now = run({ ...now, events: [] }, TICK)));
  return frames;
}
function until(start: World, is: (world: World) => boolean, most = 40): World {
  let now = start;
  for (let tick = 0; tick < most * TICK_HZ; tick += 1) {
    if (is(now)) return now;
    now = run({ ...now, events: [] }, TICK);
  }
  throw new Error("it never came to that");
}
const isDoing = (act: MoleAct) => (world: World): boolean => world.farm.moles[0]?.act === act;
const said = (frames: readonly World[], type: GameEvent["type"]): number => frames.flatMap(({ events }) => events).filter((event) => event.type === type).length;
/** A mole blinking beside the crop on tile 0. */
const blinking = (changes: Partial<Mole> = {}): Mole => {
  const { x, z } = tileCenter(0);
  return aMole({ act: "blink", x, z: z + MOLE.beside, goal: { tile: 0 }, ...changes });
};

describe("a mound", () => {
  test("goes at 1.5 m/s and straight through the fence", () => {
    const start = night([aMole({ x: -22, z: 0 })]);

    const after = run(start, 1);
    const inside = until(start, isDoing("blink"));

    expect(distance(moleIn(start), moleIn(after))).toBeCloseTo(1.5, 5);
    expect(Math.abs(moleIn(inside).x)).toBeLessThan(18);
  });

  test("keeps to the target it picked, and picks another when that is gone", () => {
    const first = run(night([aMole()]), 0.2);
    const { goal } = moleIn(first);

    const later = run(first, 0.5);
    const robbed = run({ ...later, farm: { ...later.farm, tiles: later.farm.tiles.map((tile, at) => (goal && "tile" in goal && at === goal.tile ? EMPTY_TILE : tile)) } }, TICK);

    expect(moleIn(later).goal).toBe(goal);
    expect(moleIn(robbed).goal).not.toBeNull();
    expect(moleIn(robbed).goal).not.toEqual(goal);
  });

  test("never goes for what another mole is after", () => {
    const { farm } = run(night([aMole({ id: 7 }), aMole({ id: 8 })]), 0.2);

    expect(farm.moles[0]?.goal).not.toEqual(farm.moles[1]?.goal);
  });

  test("leaves a farm with nothing to bite", () => {
    expect(run(night([aMole()], { tiles: planted() }), 0.1).farm.moles).toEqual([]);
  });
});

describe("a mole that is up", () => {
  test("breaks through beside its crop, blinks for 1.2 s, and only then the crop is gone", () => {
    const start = night([aMole({ x: -8, z: -2 })]);

    const blinks = until(start, isDoing("blink"));
    const { goal } = moleIn(blinks);
    const almost = run(blinks, MOLE.blinkSeconds - 2 * TICK);
    const bitten = run(almost, 3 * TICK);

    expect(MOLE.blinkSeconds).toBe(1.2);
    expect(goal && "tile" in goal && distance(moleIn(blinks), tileCenter(goal.tile))).toBeCloseTo(MOLE.beside, 5);
    expect(crops(almost)).toBe(4);
    expect(crops(bitten)).toBe(3);
    expect(bitten.farm.report.eaten).toBe(1);
    expect(moleIn(bitten).act).toBe("bite");
  });

  test("bites three times, travelling as a mound in between, and is gone", () => {
    const frames = film(night([aMole({ x: -8, z: -2 })]), 50);

    expect(crops(frames.at(-1) ?? night([]))).toBe(1);
    expect(frames.at(-1)?.farm.moles).toEqual([]);
    expect([said(frames, "surfaced"), said(frames, "gnawed"), said(frames, "burrowed"), said(frames, "eaten")]).toEqual([3, 3, 3, 3]);
  });

  test("goes for something a few meters off next, though a crop lies closer", () => {
    const start = night([blinking({ since: MOLE.blinkSeconds })], { tiles: planted(0, 1, 40) });

    const next = until(start, (world) => isDoing("tunnel")(world) && moleIn(world).goal !== null);

    expect(moleIn(next).goal).toEqual({ tile: 40 });
  });

  test("shows a ring over its crop that is full as it bites", () => {
    const { farm } = night([blinking({ since: MOLE.blinkSeconds / 2 })]);

    expect(takings(farm)).toEqual([{ tile: 0, share: 0.5 }]);
    expect(takings({ ...farm, moles: [aMole({ goal: { tile: 0 } })] })).toEqual([]);
  });

  test("takes 30 off a wall, from inside, and breaks one with no more than that", () => {
    const square = squareAt({ x: -12, z: 0 }) ?? -1;
    const at = (wall: Structure) => until(night([aMole({ x: -20, z: 0 })], { tiles: planted(), structures: [wall] }), (world) => said([world], "gnawed") > 0);

    const strong = at(aStructure({ square }));
    const weak = at(aStructure({ square, hp: 30 }));

    expect(strong.farm.structures[0]?.hp).toBe(WALL.hp - 30);
    expect(moleIn(strong).x).toBeGreaterThan(squareCenter(square).x);
    expect(weak.farm.structures).toEqual([]);
    expect(weak.events).toContainEqual({ type: "broken", square });
  });

  test("stops a turret as anything else does, whatever its make", () => {
    const turret = aStructure({ kind: "turret", make: "rattle", hp: 0, square: squareAt({ x: -5, z: 0 }) ?? -1 });

    const bitten = until(night([aMole()], { tiles: planted(), structures: [turret] }), (world) => said([world], "gnawed") > 0);

    expect(bitten.farm.structures[0]?.cooldown).toBeGreaterThanOrEqual(SPITTER.jamSeconds - TICK);
    expect(bitten.events).toContainEqual({ type: "jammed", turret: turret.id });
  });
});

describe("hitting a mole", () => {
  const strike = (mole: Mole, gun: Gun, slot: 0 | null = 0) => strikeEnemy(night([mole]).farm, [], 7, { gun, angle: 0, slot });

  test("counts double while it blinks, and before that a seed leaves it in its hole", () => {
    const rising = strike(blinking({ act: "rise" }), SEED);

    expect(strike(blinking(), SEED)).toMatchObject({ weak: true, damage: SEED.damage * WEAK_DAMAGE });
    expect(rising).toMatchObject({ weak: false, damage: SEED.damage });
    expect(rising.farm.moles[0]).toMatchObject({ act: "rise", x: tileCenter(0).x, goal: { tile: 0 } });
  });

  test.each([["a seed", SEED], ["a bolt", BOLT]])("with %s while it blinks throws it off the crop like any thief, so nothing is bitten", (_what, gun) => {
    const start = night([blinking({ since: 1 })]);
    const hit = strike(blinking({ since: 1 }), gun);

    const later = run({ ...start, farm: hit.farm }, MOLE.hurtSeconds + MOLE.diveSeconds + 0.1);

    expect(hit.events).toContainEqual({ type: "thrownOff", enemy: "mole", id: 7, tile: 0 });
    expect((hit.farm.moles[0]?.x ?? 0) - tileCenter(0).x).toBeCloseTo(STEALING.knock, 1);
    expect(hit.farm.moles[0]).toMatchObject({ act: "hurt", goal: null });
    expect(crops(later)).toBe(4);
    expect(moleIn(later)).toMatchObject({ act: "tunnel", bites: 0 });
  });

  test("by a turret's bolt does not: that takes a player", () => {
    expect(strike(blinking(), BOLT, null).farm.moles[0]?.act).toBe("blink");
  });

  test("until it staggers throws it out too, whatever the gun", () => {
    const hit = strike(blinking({ poise: 1 }), SEED);

    expect(hit.farm.moles[0]).toMatchObject({ act: "hurt", staggered: POISE.stagger });
  });

  test("under the ground does nothing, but a burst on the mound pushes it up staggered and unhurt", () => {
    const burst = strike(aMole({ act: "tunnel" }), SHELL);

    expect(burst).toMatchObject({ damage: 0 });
    expect(burst.farm.moles[0]).toMatchObject({ act: "hurt", hp: MOLE.hp, staggered: POISE.stagger });
    expect(burst.events.map(({ type }) => type)).toEqual(["surfaced", "staggered"]);
  });
});

describe("a shot at a mole", () => {
  const shotAt = (gun: Gun, slot: 0 | null = 0): Shot => ({ x: -1, z: 0, from: { x: -3, z: 0 }, slot, gun, angle: 0, speed: 20, seconds: TICK, struck: [] });
  /** What was on the first player's screen, three ticks behind. */
  const seenAs = (under: boolean, act: MoleAct, gun: Gun): World => {
    const world = night([aMole({ act })], {}, { ...away, lag: 3 });
    const moment = { enemies: [{ id: 7, x: 0, z: 0, ...(under && { under: true as const }) }], hazards: [] };
    return flyShots({ ...world, shots: [shotAt(gun)], past: [moment, moment, moment, moment] }, TICK);
  };

  test("flies over a mound", () => {
    expect(flyShots({ ...night([aMole()]), shots: [shotAt(SEED)] }, TICK).events).toEqual([]);
  });

  test("hits one its shooter still saw up, though it has just gone under", () => {
    expect(moleIn(seenAs(false, "tunnel", SEED)).hp).toBe(MOLE.hp - SEED.damage);
  });

  test("misses one its shooter still saw as a mound, though it has just come up", () => {
    expect(moleIn(seenAs(true, "blink", SEED)).hp).toBe(MOLE.hp);
  });

  test("that bursts on a mound pushes it up, a turret's shell too", () => {
    for (const slot of [0, null] as const) {
      const up = moleIn(flyShots({ ...night([aMole()]), shots: [shotAt(SHELL, slot)] }, TICK));
      expect(up).toMatchObject({ act: "hurt", staggered: POISE.stagger, hp: MOLE.hp });
    }
  });

  test("that sticks finds nothing to cling to on a mound, and bursts there", () => {
    const world = flyShots({ ...night([aMole()]), shots: [shotAt({ ...SHELL, sticks: true })] }, TICK);

    expect(world.shots).toEqual([]);
    expect(moleIn(world).act).toBe("hurt");
  });
});

describe("E on a mound", () => {
  const stomp = (world: World) => applyAction(world, 0, { type: "interact", down: true, tile: null, dish: null });

  test("pushes the mole up staggered under a player who stands on it, and the next E finishes it", () => {
    const start = night([aMole({ x: 0.5 })], {}, { x: 0, z: 0 });

    const up = stomp(start);
    const kicked = stomp(up);

    expect(interactionFor(start, playerIn(start, 0), null, null)).toEqual({ kind: "stomp", id: 7 });
    expect(moleIn(up)).toMatchObject({ act: "hurt", staggered: POISE.stagger });
    expect(up.events).toContainEqual({ type: "surfaced", id: 7, by: 0, x: 0.5, z: 0 });
    expect(kicked.farm.moles).toEqual([]);
  });

  test("does nothing from beside it, nor to one that is up", () => {
    const beside = night([aMole({ x: MOLE.stompReach + 0.1 })], {}, { x: 0, z: 0 });
    const up = night([aMole({ act: "blink" })], {}, { x: 0, z: 0 });

    for (const world of [beside, up]) expect(interactionFor(world, playerIn(world, 0), null, null)).toBeNull();
  });

  test("counts where the player saw the mound, though it has just come up", () => {
    const moment = { enemies: [{ id: 7, x: 0, z: 0, under: true as const }], hazards: [] };
    const world = { ...night([blinking()], {}, { x: 0, z: 0, lag: 2 }), past: [moment, moment, moment] };

    expect(moleIn(stomp(world)).act).toBe("hurt");
  });

  test("helps a partner who is down up first", () => {
    const start = night([aMole()], {}, { x: 0, z: 0 });
    const world = { ...start, players: start.players.map((each) => (each.slot === 1 ? { ...each, x: 0.5, z: 0, hp: 0 } : each)) };

    expect(interactionFor(world, playerIn(world, 0), null, null)).toEqual({ kind: "revive" });
  });
});

describe("the turrets", () => {
  const square = squareAt({ x: 4, z: 0 }) ?? -1;
  const post = squareCenter(square);
  /** Shots a ready turret of this make fires at three moles together, 4 m off, all doing the same. */
  const shotsOf = (make: TurretMake, act: MoleAct): number => {
    const moles = [0, 1, 2].map((each) => aMole({ id: 7 + each, act, x: post.x - 4, z: post.z + each * 0.3 }));
    const turret = aStructure({ kind: "turret", hp: 0, square, ...(make !== "scarecrow" && { make }) });
    return fireTurrets(night(moles, { structures: [turret] }), TICK).shots.length;
  };

  test.each<[TurretMake, number]>([["scarecrow", 1], ["mortar", 1], ["bolt", 0], ["rattle", 0]])("a %s turret's shots at moles that are up: %i", (make, shots) => {
    expect(shotsOf(make, "blink")).toBe(shots);
  });

  test.each(Object.keys(TURRET_GUNS) as TurretMake[])("a %s turret never aims at a mound", (make) => {
    expect([shotsOf(make, "tunnel"), shotsOf(make, "dive")]).toEqual([0, 0]);
  });

  test("two scarecrow turrets beside a crop lose it, and have the mole when it comes up there again", () => {
    const around = (id: number, x: number): Structure => aStructure({ id, kind: "turret", hp: 0, square: squareAt({ x: tileCenter(0).x + x, z: tileCenter(0).z - 3 }) ?? -1 });
    const structures = [around(90, -2), around(91, 2)];
    const { x, z } = tileCenter(0);
    const visit = (hp: number) => film(night([aMole({ act: "rise", x, z: z + MOLE.beside, goal: { tile: 0 }, hp })], { structures }), MOLE.riseSeconds + MOLE.blinkSeconds + MOLE.biteSeconds + TICK).at(-1) ?? night([]);

    const first = visit(MOLE.hp);
    const second = visit(moleIn(first).hp);

    expect(crops(first)).toBe(3);
    expect(second.farm.moles).toEqual([]);
    expect(crops(second)).toBe(4);
  });
});

test("only a mole in the tunnel or going under is a mound", () => {
  const acts: readonly MoleAct[] = ["tunnel", "rise", "blink", "bite", "dive", "hurt"];

  expect(acts.filter((act) => !isUp({ act }))).toEqual(["tunnel", "dive"]);
});
