import { describe, expect, test } from "vitest";
import { angleTo } from "./enemies";
import { squareAt, squareCenter, tileCenter } from "./field";
import { spawnHarvester } from "./harvesters";
import { type Blow, finishOff, strikeEnemy } from "./hits";
import { takings } from "./stealing";
import { type CropId, distance, EMPTY_TILE, type Farm, type Gun, type Harvester, type Structure, type Tile, type World } from "./state";
import { aStructure, bareFarm, QUIET_NIGHT, run, testWorld } from "./testWorld";
import { GLUE_TRAP, GOLDEN_SEED_CHANCE, HARVESTER, NIGHT_SECONDS, SACK_MATERIALS, SLOWED_SPEED, STEALING, THORN, TICK_HZ, WALL } from "./tuning";
import { fireTurrets, type TurretMake } from "./turrets";
import { entranceById, entrancesFor, farthestWay } from "./world";

const away = { x: 11, z: -11 };
const north = entranceById("north");
const grown = (crop: CropId, days = 1): Tile => ({ ...EMPTY_TILE, crop, grown: days });
/** Carrots everywhere on the first plot but for a young pumpkin on `BEST`. */
const BEST = 9;
const tiles = bareFarm().tiles.map((tile, index) => (index === BEST ? grown("pumpkin", 0) : index < 12 ? grown("carrot") : tile));
const farmWith = (changes: Partial<Farm> = {}): Farm => ({ ...bareFarm(), ...QUIET_NIGHT, day: 18, tiles, ...changes });
const nightOf = (farm: Farm): World => testWorld({ farm, one: away, two: { x: 11, z: -10 } });
const thief = (changes: Partial<Harvester> = {}): Harvester => ({ ...tileCenter(BEST), id: 50, hp: HARVESTER.hp, maxHp: HARVESTER.hp, act: "take", since: 0.5, angle: 0, slowed: 0, loot: null, ...changes });
const first = ({ farm }: World): Harvester => {
  const [found] = farm.harvesters;
  if (!found) throw new Error("it is gone");
  return found;
};
const SEED: Gun = { damage: 1, cooldown: 0.3, pierces: false, splash: 0, slowSeconds: 0 };
const blow = (damage: number, slot: 0 | null = 0): Blow => ({ gun: { ...SEED, damage }, angle: 0, slot });

describe("a harvester pest", () => {
  test("ignores the players and the ripe crops nearby, and runs at 5 m a second for the crop worth most", () => {
    const start = nightOf(spawnHarvester(farmWith(), north.spawn));
    const inTheWay = { ...start, players: start.players.map((each) => ({ ...each, x: north.x, z: north.z, safe: 1e6 })) };

    const later = run(inTheWay, 1);
    const there = Array.from({ length: 200 }).reduce<World>((now) => (now.farm.harvesters[0]?.act === "run" ? run(now, 1 / TICK_HZ) : now), later);

    expect(HARVESTER.speed).toBe(5);
    expect(distance(first(later), north.spawn)).toBeCloseTo(HARVESTER.speed, 0);
    expect(first(there).act).toBe("take");
    expect(distance(first(there), tileCenter(BEST))).toBeLessThan(0.05);
    expect(there.players.every(({ hp }) => hp === 100)).toBe(true);
  });

  test("takes the crop in 2 s, under a ring that fills, and runs off with it", () => {
    const start = nightOf(farmWith({ harvesters: [thief({ since: 0 })] }));

    const half = run(start, HARVESTER.takeSeconds / 2);
    const taken = run(start, HARVESTER.takeSeconds + 0.1);

    expect(HARVESTER.takeSeconds).toBe(2);
    expect(takings(half.farm)).toEqual([{ tile: BEST, share: expect.closeTo(0.5, 1) as number }]);
    expect(taken.farm.tiles[BEST]?.crop).toBeNull();
    expect(taken.events).toContainEqual({ type: "stole", id: 50, tile: BEST, crop: "pumpkin", thief: "harvester" });
    expect(first(taken)).toMatchObject({ act: "carry", loot: "pumpkin" });
    expect(takings(taken.farm)).toEqual([]);
  });

  test("gets away by the nearest way out, and only then is the crop lost", () => {
    const start = nightOf(farmWith({ harvesters: [thief({ act: "carry", loot: "pumpkin" })] }));

    const running = run(start, 1);
    const gone = run(start, 12);

    expect(running.farm.report.eaten).toBe(0);
    expect(gone.farm.harvesters).toEqual([]);
    expect(gone.farm.report.eaten).toBe(1);
    expect(gone.events).toContainEqual({ type: "escaped", id: 50, crop: "pumpkin" });
  });

  test("goes for another crop when its own is gone, and leaves with nothing from a bare field", () => {
    const eaten = farmWith({ harvesters: [thief()], tiles: tiles.map((tile, index) => (index === BEST ? EMPTY_TILE : tile)) });
    const bare = farmWith({ harvesters: [thief()], tiles: tiles.map(() => EMPTY_TILE) });

    expect(first(run(nightOf(eaten), 0.5)).act).toBe("run");
    expect(run(nightOf(bare), 12).farm).toMatchObject({ harvesters: [], report: { eaten: 0 } });
  });

  test("shares the field with a second one: each goes for a crop of its own", () => {
    const two = spawnHarvester(spawnHarvester(farmWith(), north.spawn), { x: north.spawn.x + 1, z: north.spawn.z });
    const taking = run(nightOf(two), 6.5).farm.harvesters;
    const { tiles: left } = run(nightOf(two), 25).farm;

    expect(new Set(taking.map(({ x, z }) => `${x.toFixed(1)} ${z.toFixed(1)}`)).size).toBe(2);
    expect(left.filter(({ crop }) => crop).length).toBe(10);
    expect(left[BEST]?.crop).toBeNull();
  });

  test("waits out in the trees for as long as it was told to, where it can be seen and shot", () => {
    const start = nightOf(spawnHarvester(farmWith(), north.spawn, false, 3));

    expect(first(run(start, 2.8))).toMatchObject(north.spawn);
    expect(distance(first(run(start, 4)), north.spawn)).toBeGreaterThan(3);
  });

  test("goes over a wall that closes its way in, and leaves the wall as it was", () => {
    const wall: Structure = aStructure({ id: 90, square: squareAt(north) ?? -1 });
    let now = nightOf(spawnHarvester(farmWith({ structures: [wall] }), north.spawn));
    for (let tick = 0; tick < 5.5 * TICK_HZ; tick += 1) now = run(now, 1 / TICK_HZ);

    expect(first(now).act).toBe("take");
    expect(now.farm.structures[0]?.hp).toBe(WALL.hp);
  });
});

describe("a harvester pest that is hit", () => {
  test("by a player at its crop is thrown off it as every thief is, the ring bursts, and it starts over", () => {
    const struck = strikeEnemy(farmWith({ harvesters: [thief({ since: 1.8 })] }), [], 50, blow(1));
    const [thrown] = struck.farm.harvesters;

    expect(struck.events).toContainEqual({ type: "thrownOff", enemy: "harvester", id: 50, tile: BEST });
    expect(distance(thrown ?? away, tileCenter(BEST))).toBeCloseTo(STEALING.knock, 1);
    expect(thrown).toMatchObject({ act: "hurt", since: 0 });
    const lying = run(nightOf(struck.farm), STEALING.dazeSeconds - 0.1);
    expect(first(lying)).toMatchObject({ act: "hurt", x: thrown?.x, z: thrown?.z });
    const back = run(nightOf(struck.farm), STEALING.dazeSeconds + 1);
    expect(first(back)).toMatchObject({ act: "take", loot: null });
    expect(first(back).since).toBeLessThan(1);
  });

  test("by a turret keeps at its crop: throwing a thief off stays with the players", () => {
    const struck = strikeEnemy(farmWith({ harvesters: [thief()] }), [], 50, blow(1, null));

    expect(struck.events).toEqual([]);
    expect(struck.farm.harvesters[0]?.act).toBe("take");
  });

  test("by a turret that shoves it onto the next crop starts over there, under a ring that stands its full time", () => {
    const grumpy: Blow = { gun: { ...SEED, push: 1.2 }, angle: 0, slot: null };
    const struck = strikeEnemy(farmWith({ harvesters: [thief({ since: 1.8 })] }), [], 50, grumpy);
    const soon = run(nightOf(struck.farm), 0.5);

    expect(distance(struck.farm.harvesters[0] ?? away, tileCenter(BEST))).toBeGreaterThan(1);
    expect(soon.farm.tiles).toEqual(tiles);
    expect(takings(struck.farm)).toEqual([]);
  });

  test("while it runs keeps its crop until it is dead, and then the crop is in the farm's store", () => {
    const farm = farmWith({ harvesters: [thief({ act: "carry", loot: "pumpkin" })] });

    const hurt = strikeEnemy(farm, [], 50, blow(1));
    const dead = strikeEnemy(farm, [], 50, blow(99));

    expect(hurt.farm.harvesters[0]).toMatchObject({ act: "carry", loot: "pumpkin" });
    expect(dead.farm.harvesters).toEqual([]);
    expect(dead.farm.crops.pumpkin).toBe(farm.crops.pumpkin + 1);
    expect(dead.events).toContainEqual({ type: "dropped", id: 50, crop: "pumpkin", thief: "harvester", ...tileCenter(BEST) });
  });

  test("by the boot at its crop bursts the ring and drops what it holds", () => {
    const off = finishOff(farmWith({ harvesters: [thief()] }), 50);
    const robbed = finishOff(farmWith({ harvesters: [thief({ act: "carry", loot: "carrot" })] }), 50);

    expect(off.events).toContainEqual({ type: "thrownOff", enemy: "harvester", id: 50, tile: BEST });
    expect(robbed.farm.crops.carrot).toBe(bareFarm().crops.carrot + 1);
  });
});

describe("the golden seed a harvester pest leaves", () => {
  const MANY = 1000;
  const killed = (changes: Partial<Harvester>, seed: number) => strikeEnemy(farmWith({ harvesters: [thief(changes)], random: seed * 7919 + 1 }), [], 50, blow(99));
  const seedsOf = (changes: Partial<Harvester>) => Array.from({ length: MANY }, (_, seed) => killed(changes, seed)).filter(({ events }) => events.some(({ type }) => type === "goldenSeed"));

  test("falls one time in ten, and is of the crop it carries", () => {
    const lucky = seedsOf({ act: "carry", loot: "tomato" });

    expect(GOLDEN_SEED_CHANCE).toBe(0.1);
    expect(lucky.length / MANY).toBeGreaterThan(0.07);
    expect(lucky.length / MANY).toBeLessThan(0.13);
    for (const { farm, events } of lucky) {
      expect(farm.goldenSeeds).toEqual({ carrot: 0, tomato: 1, pumpkin: 0, mushroom: 0 });
      expect(events).toContainEqual({ type: "goldenSeed", crop: "tomato", ...tileCenter(BEST) });
    }
  });

  test("is of the crop it was after when it had none yet, and never of a mushroom, which nobody can plant", () => {
    const wild = tiles.map((_, index) => (index === 0 ? grown("mushroom") : EMPTY_TILE));
    const forest = strikeEnemy(farmWith({ tiles: wild, harvesters: [thief({ act: "carry", loot: "mushroom" })], random: 0 }), [], 50, blow(99));

    expect(seedsOf({ act: "run" }).every(({ farm }) => farm.goldenSeeds.pumpkin === 1)).toBe(true);
    expect(forest.farm.goldenSeeds.mushroom).toBe(0);
  });

  test("is of the crop it stood at, or the next best on the run, when another one is after the best", () => {
    const first = thief({ id: 49, act: "take" });
    const second = (changes: Partial<Harvester>) =>
      Array.from({ length: MANY }, (_, seed) => strikeEnemy(farmWith({ harvesters: [first, thief({ ...tileCenter(0), ...changes })], random: seed * 7919 + 1 }), [], 50, blow(99))).filter(({ events }) => events.some(({ type }) => type === "goldenSeed"));

    for (const act of ["take", "run"] as const) {
      const lucky = second({ act });
      expect(lucky.length, act).toBeGreaterThan(0);
      expect(lucky.every(({ farm }) => farm.goldenSeeds.carrot === 1), act).toBe(true);
    }
  });
});

describe("the one with the gold sack", () => {
  const ALL_LAND = { south: true, east: true, west: true, north: true };

  test("takes nothing and crosses from one way in to the opposite one in about 12 s on a farm with all its land", () => {
    for (const { id, spawn } of entrancesFor(ALL_LAND)) {
      let now = nightOf(spawnHarvester(farmWith({ land: ALL_LAND, secondsLeft: NIGHT_SECONDS }), spawn, true));
      let last: Harvester | undefined;
      let ticks = 0;
      for (; now.farm.harvesters[0] && ticks < 30 * TICK_HZ; ticks += 1) {
        [last] = now.farm.harvesters;
        now = run(now, 1 / TICK_HZ);
      }

      expect(ticks / TICK_HZ, id).toBeGreaterThan(10);
      expect(ticks / TICK_HZ, id).toBeLessThan(14.5);
      expect(distance(last ?? away, entranceById(farthestWay(id, ALL_LAND)).spawn), id).toBeLessThan(1);
      expect(now.farm.report.eaten).toBe(0);
      expect(now.farm.tiles).toEqual(tiles);
    }
  });

  test("leaves 2 of the material the farm has least of when it is stopped, by a shot or by the boot, and no crop or seed", () => {
    const farm = farmWith({ harvesters: [thief({ act: "run", loaded: true })], materials: { slime: 4, feathers: 1, shell: 3 } });

    const shot = strikeEnemy(farm, [], 50, blow(99));
    const kicked = finishOff(farm, 50);

    expect(SACK_MATERIALS).toBe(2);
    for (const { farm: after, events } of [shot, kicked]) {
      expect(events).toContainEqual({ type: "sackBurst", material: "feathers", ...tileCenter(BEST) });
      expect(after.materials).toEqual({ slime: 4, feathers: 3, shell: 3 });
      expect(events.filter(({ type }) => type === "gained")).toHaveLength(2);
      expect(after.crops).toEqual(farm.crops);
      expect(after.goldenSeeds).toEqual(farm.goldenSeeds);
    }
  });
});

describe("what a turret's kill leaves", () => {
  const byTurret = (changes: Partial<Harvester>) => strikeEnemy(farmWith({ harvesters: [thief(changes)], materials: { slime: 4, feathers: 1, shell: 3 } }), [], 50, blow(99, null));

  test("is nothing of a gold sack, since materials are earned by the players", () => {
    const { farm, events } = byTurret({ act: "run", loaded: true });

    expect(farm.harvesters).toEqual([]);
    expect(farm.materials).toEqual({ slime: 4, feathers: 1, shell: 3 });
    expect(events).toEqual([]);
  });

  test("is the crop it had stolen, whoever kills it", () => {
    const { farm, events } = byTurret({ act: "carry", loot: "pumpkin" });

    expect(farm.crops.pumpkin).toBe(bareFarm().crops.pumpkin + 1);
    expect(events).toContainEqual(expect.objectContaining({ type: "dropped", id: 50, crop: "pumpkin" }));
  });
});

describe("what stands on the farm against a harvester pest", () => {
  const post = { x: 3, z: 0 };
  const near = { x: 5, z: 0 };
  const shotsOf = (make: TurretMake, harvesters: readonly Harvester[]) => {
    const turret = aStructure({ id: 90, kind: "turret", square: squareAt(post) ?? -1, ...(make !== "scarecrow" && { make }) });
    return fireTurrets(nightOf(farmWith({ harvesters, structures: [turret] })), 0.05).shots.length;
  };

  test("a scarecrow turret aims at it as at a slug", () => {
    expect(shotsOf("scarecrow", [thief({ ...near, act: "run" })])).toBe(1);
  });

  test("no turret aims at a gold sack or counts it into a pack: that one is the pair's", () => {
    const sack = thief({ ...near, act: "run", loaded: true });
    const far = { ...sack, x: 8 };

    expect(shotsOf("scarecrow", [sack])).toBe(0);
    expect(shotsOf("scarecrow", [sack, thief({ ...near, id: 51, act: "run" })])).toBe(1);
    expect(shotsOf("mortar", [far, { ...far, id: 51 }, { ...far, id: 52 }])).toBe(0);
  });

  test("a bolt thrower and a crow rattle leave it alone, and a mortar turret wants three in one burst", () => {
    const one = thief({ x: 8, z: 0, act: "run" });
    expect(shotsOf("bolt", [one])).toBe(0);
    expect(shotsOf("rattle", [one])).toBe(0);
    expect(shotsOf("mortar", [one])).toBe(0);
    expect(shotsOf("mortar", [one, { ...one, id: 51 }, { ...one, id: 52 }])).toBe(1);
  });

  const square = squareAt({ x: 0, z: 0 }) ?? -1;
  const onto = (changes: Partial<Farm>) => run(nightOf(farmWith({ harvesters: [thief({ ...squareCenter(square), act: "run" })], ...changes })), 0.05);

  test("a glue trap slows it as it slows a slug", () => {
    const stuck = onto({ structures: [aStructure({ id: 90, kind: "glueTrap", square, hp: GLUE_TRAP.uses })] });
    const before = first(stuck);

    expect(before.slowed).toBeCloseTo(GLUE_TRAP.slowSeconds, 1);
    expect(distance(first(run(stuck, 0.5)), before)).toBeCloseTo(HARVESTER.speed * SLOWED_SPEED * 0.5, 1);
  });

  test("a thornbush pricks it and slows it as it does a slug", () => {
    const pricked = onto({ thorns: [{ id: 91, square, grown: 9, uses: 2 }] });

    expect(first(pricked)).toMatchObject({ hp: HARVESTER.hp - THORN.damage, slowed: THORN.slowSeconds });
    expect(pricked.farm.thorns[0]?.uses).toBe(1);
    expect(pricked.events).toContainEqual(expect.objectContaining({ type: "hit", enemy: "harvester", id: 50 }));
    expect(pricked.events).toContainEqual(expect.objectContaining({ type: "pricked", id: 50 }));
  });
});

test("a harvester pest faces the way it runs", () => {
  const start = nightOf(spawnHarvester(farmWith(), north.spawn));
  const later = run(start, 0.5);

  expect(first(later).angle).toBeCloseTo(angleTo(north.spawn, first(later)), 1);
});
