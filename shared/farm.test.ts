import { describe, expect, test } from "vitest";
import { applyAction } from "./actions";
import { stepWorld } from "./simulation";
import { tileCenter } from "./field";
import { EMPTY_TILE, newPlayer, NO_CROPS, NO_SEEDS, type Player, type Slug, type Tile, total, type World } from "./state";
import { aSlug, bareFarm, playerIn } from "./testWorld";
import {
  BOTH_DOWN_CROPS_LOST,
  CAN_USES,
  CROPS,
  DAWN_AFTER_LAST,
  DAY_SECONDS,
  DUSK_SECONDS,
  FARM_HALF_SIZE,
  FREE_SEEDS,
  DAY_ONE_SLUGS,
  LAST_FALL_SECONDS,
  NIGHT_BASE_SLUGS,
  NIGHT_SECONDS,
  PLAYER_MAX_HP,
  REVIVE_SECONDS,
  REVIVED_HP,
  SHOOTER,
  SLUG,
  START_AMMO,
  START_CARROTS,
  START_SEEDS,
  TICK_HZ,
  WELL,
} from "./tuning";

const TILE = 8;
const ripe: Tile = { ...EMPTY_TILE, crop: "carrot", grown: CROPS.carrot.days, watered: false };
const young: Tile = { ...EMPTY_TILE, crop: "carrot", grown: 0, watered: false };

/** Two players standing next to `TILE`, with the day under way. */
function world(changes: { farm?: Partial<World["farm"]>; one?: Partial<Player>; two?: Partial<Player> } = {}): World {
  const spot = tileCenter(TILE);
  return {
    farm: { ...bareFarm(), phase: "day", secondsLeft: DAY_SECONDS, ...changes.farm },
    players: [
      { ...newPlayer(0, "One"), ...spot, ...changes.one },
      { ...newPlayer(1, "Two"), ...spot, ...changes.two },
    ],
    shots: [],
    events: [],
  };
}

function tiles(...planted: readonly [number, Tile][]): Tile[] {
  const field = [...bareFarm().tiles];
  for (const [index, tile] of planted) field[index] = tile;
  return field;
}

function run(start: World, seconds: number): World {
  let now = start;
  for (let tick = 0; tick < Math.round(seconds * TICK_HZ); tick += 1) now = stepWorld(now, 1 / TICK_HZ);
  return now;
}

const player = (from: World, slot: number): Player => {
  const found = from.players.find((candidate) => candidate.slot === slot);
  if (!found) throw new Error(`no player ${slot}`);
  return found;
};

describe("planting and watering", () => {
  test("planting uses one seed and fills the tile", () => {
    const after = applyAction(world(), 0, { type: "use", tool: "seeds", tile: TILE, crop: "carrot" });

    expect(after.farm.tiles[TILE]).toEqual(young);
    expect(after.farm.seeds.carrot).toBe(START_SEEDS - 1);
    expect(after.events).toEqual([{ type: "planted", slot: 0, tile: TILE }]);
  });

  test.each([
    ["the tile is taken", world({ farm: { tiles: tiles([TILE, young]) } })],
    ["there are no seeds", world({ farm: { seeds: NO_SEEDS } })],
    ["the player is too far away", world({ one: { x: -11, z: -11 } })],
    ["the player is downed", world({ one: { hp: 0 } })],
    ["it is morning", world({ farm: { phase: "morning" } })],
  ])("planting does nothing when %s", (_why, before) => {
    expect(applyAction(before, 0, { type: "use", tool: "seeds", tile: TILE, crop: "carrot" })).toBe(before);
  });

  test("a tile that does not exist is ignored", () => {
    const before = world();
    for (const tile of [-1, 9999, 1.5]) {
      expect(applyAction(before, 0, { type: "use", tool: "seeds", tile, crop: "carrot" })).toBe(before);
    }
  });

  test("watering wets a planted tile once and uses the can", () => {
    const dry = world({ farm: { tiles: tiles([TILE, young]) } });

    const wet = applyAction(dry, 0, { type: "use", tool: "can", tile: TILE });

    expect(wet.farm.tiles[TILE]?.watered).toBe(true);
    expect(player(wet, 0).water).toBe(CAN_USES - 1);
    expect(applyAction(wet, 0, { type: "use", tool: "can", tile: TILE })).toBe(wet);
  });

  test("an empty can must be refilled at the well", () => {
    const empty = world({ farm: { tiles: tiles([TILE, young]) }, one: { water: 0 } });
    expect(applyAction(empty, 0, { type: "use", tool: "can", tile: TILE })).toBe(empty);

    const atWell = world({ one: { ...WELL, water: 0 } });
    const filled = applyAction(atWell, 0, { type: "interact", down: true, tile: null, dish: null });
    expect(player(filled, 0).water).toBe(CAN_USES);
  });
});

describe("harvesting", () => {
  test("gives the carrot and its tops, and empties the tile", () => {
    const after = applyAction(world({ farm: { tiles: tiles([TILE, ripe]) } }), 0, { type: "interact", down: true, tile: TILE, dish: null });

    expect(after.farm.crops.carrot).toBe(START_CARROTS + 1);
    expect(after.farm.byproducts.carrot).toBe(START_AMMO + CROPS.carrot.byproduct);
    expect(after.farm.tiles[TILE]?.crop).toBeNull();
  });

  test("two players grabbing the same carrot get one between them", () => {
    const grab = { type: "interact", down: true, tile: TILE, dish: null } as const;
    const after = applyAction(applyAction(world({ farm: { tiles: tiles([TILE, ripe]) } }), 0, grab), 1, grab);

    expect(after.farm.crops.carrot).toBe(START_CARROTS + 1);
  });

  test("each crop gives itself and its own byproduct", () => {
    const pumpkin: Tile = { ...EMPTY_TILE, crop: "pumpkin", grown: CROPS.pumpkin.days, watered: false };
    const grab = { type: "interact", down: true, tile: TILE, dish: null } as const;

    const after = applyAction(world({ farm: { tiles: tiles([TILE, pumpkin]) } }), 0, grab);

    expect(after.farm.crops.pumpkin).toBe(1);
    expect(after.farm.byproducts.pumpkin).toBe(CROPS.pumpkin.byproduct);
    expect(after.events).toMatchObject([{ type: "harvested", slot: 0, tile: TILE, crop: "pumpkin" }]);
  });

  test("a carrot that is still growing stays in the ground", () => {
    const after = applyAction(world({ farm: { tiles: tiles([TILE, young]) } }), 0, { type: "interact", down: true, tile: TILE, dish: null });

    expect(after.farm.tiles[TILE]).toEqual(young);
    expect(after.farm.crops.carrot).toBe(START_CARROTS);
  });
});

describe("the day", () => {
  test("starts only when both players are ready", () => {
    const morning = world({ farm: { phase: "morning", secondsLeft: 0 } });

    const oneReady = run(applyAction(morning, 0, { type: "ready", ready: true }), 1);
    expect(oneReady.farm.phase).toBe("morning");

    const bothReady = run(applyAction(oneReady, 1, { type: "ready", ready: true }), 0.1);
    expect(bothReady.farm.phase).toBe("day");
    expect(bothReady.players.some((each) => each.ready)).toBe(false);
  });

  test("runs day, dusk, night, then the next morning", () => {
    const dusk = run(world(), DAY_SECONDS + 0.1);
    expect(dusk.farm.phase).toBe("dusk");
    const night = run(dusk, DUSK_SECONDS);
    expect(night.farm.phase).toBe("night");
    // One slug at a meal that never ends, far from both players, so only the clock can end the night.
    const slug = aSlug({ ...tileCenter(TILE), act: "eat", meal: -NIGHT_SECONDS * 2 });
    const players = night.players.map((player) => ({ ...player, x: 11, z: 11 }));
    const tonight = night.farm.tonight && { ...night.farm.tonight, next: night.farm.tonight.waves.length };
    const peaceful = { ...night, players, farm: { ...night.farm, tonight, tiles: tiles([TILE, young]), slugsToCome: 0, crowsToCome: 0, slugs: [slug] } };
    const lateNight = run(peaceful, NIGHT_SECONDS - 1);
    expect(lateNight.farm).toMatchObject({ phase: "night", day: 1 });
    expect(run(lateNight, 1.1).farm).toMatchObject({ phase: "morning", day: 2 });
  });

  test("stands still while only one player is here", () => {
    const full = world({ farm: { tiles: tiles([TILE, young]) } });
    const alone = { ...full, players: full.players.slice(0, 1) };

    expect(run(alone, 5).farm).toBe(alone.farm);
    expect(applyAction(alone, 0, { type: "use", tool: "can", tile: TILE })).toBe(alone);
  });

  test("by morning watered crops grow, dry ones wait, and all soil is dry", () => {
    const before = world({
      farm: { phase: "night", secondsLeft: 0.01, tiles: tiles([0, { ...young, watered: true }], [1, young]) },
      one: { hp: 0 },
    });

    const after = run(before, 0.1);

    expect(after.farm.tiles[0]).toMatchObject({ crop: "carrot", grown: 1, watered: false });
    expect(after.farm.tiles[1]).toEqual({ ...young, dry: true });
    expect(player(after, 0).hp).toBe(PLAYER_MAX_HP);
  });

  test("a carrot watered two days running is ready, and never grows past ready", () => {
    let now = world({ farm: { tiles: tiles([0, young]) } });
    for (let day = 0; day < 4; day += 1) {
      const watered = now.farm.tiles.map((tile) => (tile.crop ? { ...tile, watered: true } : tile));
      now = run({ ...now, farm: { ...now.farm, tiles: watered, phase: "night", secondsLeft: 0.01 } }, 0.05);
      expect(now.farm.tiles[0]?.grown).toBe(Math.min(day + 1, CROPS.carrot.days));
    }
  });
});

test("however badly a night went, the morning brings free carrot seeds and no free ammo: the crossbow and mortar live on what was grown", () => {
  for (const day of [1, 2, 5, 30]) {
    const broke = world({ farm: { phase: "night", secondsLeft: 0.01, day, byproducts: NO_CROPS, seeds: NO_SEEDS } });

    const { farm } = run(broke, 0.05);

    expect(farm.byproducts).toEqual(NO_CROPS);
    expect(farm.seeds.carrot).toBe(FREE_SEEDS);
  }
});

test.each([1, 4, 10, 30])("on day %i, a struggling farm keeps at least a third of its crops, even undefended", (day) => {
  const growing: Tile = { ...EMPTY_TILE, crop: "carrot", grown: 1, watered: true };
  for (const [planted, random] of [4, 6, 12, 24].flatMap((crops) => [1, 2, 3].map((seed) => [crops, seed] as const))) {
    const field = bareFarm().tiles.map((tile, index) => (index < planted ? growing : tile));
    const dusk = world({
      farm: { phase: "dusk", secondsLeft: 0.01, day, tiles: field, random },
      // They do nothing and never fall: what is trampled when both are down comes on top, and is counted below.
      one: { x: 11, z: 11, safe: 1e6 },
      two: { x: -11, z: 11, safe: 1e6 },
    });

    const { farm } = run(dusk, NIGHT_SECONDS + 0.2);

    expect(farm.phase).toBe("morning");
    expect(farm.tiles.filter((tile) => tile.crop).length).toBeGreaterThanOrEqual(Math.floor(planted / 3));
  }
});

describe("dawn", () => {
  const night = { phase: "night", secondsLeft: 100, slugsToCome: 0, crowsToCome: 0 } as const;

  test("comes soon after the last enemy is gone, so nobody has to wait for nothing", () => {
    const quiet = run(world({ farm: night }), 0.1);

    expect(quiet.farm.secondsLeft).toBeLessThanOrEqual(DAWN_AFTER_LAST);
    expect(run(quiet, DAWN_AFTER_LAST + 0.1).farm.phase).toBe("morning");
  });

  test.each([
    ["there is still one on the farm", { slugs: [aSlug({ x: 11, z: 11 })] }],
    ["more are on their way", { slugsToCome: 1, nextSlugIn: 50 }],
    ["a crow is still to come", { crowsToCome: 1, nextCrowIn: 50 }],
  ])("does not come early while %s", (_why, farm) => {
    expect(run(world({ farm: { ...night, ...farm } }), 1).farm.secondsLeft).toBeCloseTo(99, 1);
  });

  test("never makes a night longer", () => {
    expect(run(world({ farm: { ...night, secondsLeft: 2 } }), 1).farm.secondsLeft).toBeCloseTo(1, 1);
  });
});

describe("a slug that has eaten", () => {
  const planted: Tile = { ...EMPTY_TILE, crop: "carrot", grown: 1, watered: false };
  const spot = tileCenter(TILE);
  const farAway = { one: { x: 11, z: 11 }, two: { x: 11, z: 11 } };
  const feast = (slugs: readonly Slug[]) =>
    world({ farm: { phase: "night", secondsLeft: 170, slugsToCome: 0, slugs, tiles: tiles([TILE, planted], [TILE + 1, planted]) }, ...farAway });

  test("leaves the other crops alone, crawls off the farm, and is gone", () => {
    const fed = run(feast([aSlug({ ...spot })]), SLUG.eatSeconds + 0.1);
    expect(fed.farm.slugs).toMatchObject([{ full: true }]);

    const later = run(fed, (FARM_HALF_SIZE * 2) / SLUG.speed);
    expect(later.farm.slugs).toEqual([]);
    expect(later.farm.tiles.filter((tile) => tile.crop)).toHaveLength(1);
    expect(later.farm.report.eaten).toBe(1);
  });

  test("no longer bites, but can still be shot", () => {
    const leaving = aSlug({ ...spot, full: true });
    const before = world({
      farm: { phase: "night", secondsLeft: 170, slugsToCome: 0, slugs: [leaving] },
      one: { ...spot },
      two: { x: spot.x - 3, z: spot.z, angle: 0, tool: "shooter", firing: true },
    });

    const after = run(before, 1);

    expect(playerIn(after, 0).hp).toBe(PLAYER_MAX_HP);
    expect(after.farm.slugs[0]?.hp ?? 0).toBeLessThan(SLUG.hp);
  });
});

test("a night nobody defends costs at most one crop for each slug, so the farm always survives it", () => {
  const full: Tile = { ...EMPTY_TILE, crop: "carrot", grown: 1, watered: true };
  const before = world({
    farm: { phase: "night", secondsLeft: NIGHT_SECONDS, slugsToCome: NIGHT_BASE_SLUGS, tiles: bareFarm().tiles.map(() => full) },
    one: { x: 11, z: 11 },
    two: { x: -11, z: 11 },
  });

  const { farm } = run(before, NIGHT_SECONDS + 0.1);

  expect(farm.phase).toBe("morning");
  expect(farm.tiles.filter((tile) => tile.crop).length).toBeGreaterThanOrEqual(farm.tiles.length - NIGHT_BASE_SLUGS - BOTH_DOWN_CROPS_LOST);
});

describe("slugs", () => {
  const night = { phase: "night", secondsLeft: NIGHT_SECONDS } as const;
  const away = { x: 11, z: -11 };

  test("all of the night's slugs arrive, and later nights bring more enemies", () => {
    const count = (day: number, kinds: (farm: World["farm"]) => readonly { readonly id: number }[] = (farm) => farm.slugs) => {
      const fullField = bareFarm().tiles.map(() => young);
      const duskEnd = world({ farm: { phase: "dusk", secondsLeft: 0.01, day, tiles: fullField }, one: away, two: away });
      let now = run(duskEnd, 0.05);
      const seen = new Set<number>();
      for (let tick = 0; tick < (NIGHT_SECONDS - 1) * TICK_HZ; tick += 1) {
        now = stepWorld({ ...now, players: now.players.map((each) => ({ ...each, hp: PLAYER_MAX_HP })) }, 1 / TICK_HZ);
        for (const each of kinds(now.farm)) seen.add(each.id);
      }
      return seen.size;
    };

    // Which kind of night day 4 brings is random, and a raid sends crows where a swarm sends slugs.
    const enemies = (farm: World["farm"]) => [...farm.slugs, ...farm.crows, ...farm.beetles, ...farm.spitters];
    expect(count(1)).toBe(DAY_ONE_SLUGS.reduce((sum, each) => sum + each, 0));
    expect(count(4, enemies)).toBeGreaterThan(count(1, enemies));
  });

  test("a slug walks to the nearest crop and eats it in five seconds", () => {
    const start = { ...tileCenter(TILE), x: tileCenter(TILE).x - 2 };
    const before = world({
      farm: { ...night, tiles: tiles([TILE, young]), slugs: [aSlug(start)] },
      one: away,
      two: away,
    });

    const arrived = run(before, 2 / SLUG.speed);
    expect(arrived.farm.tiles[TILE]?.crop).toBe("carrot");
    // It crawls in pulses, so it may arrive a moment late.
    const eaten = run(arrived, SLUG.eatSeconds + 0.5);
    expect(eaten.farm.tiles[TILE]?.crop).toBeNull();
    expect(eaten.farm.report.eaten).toBe(1);
  });

  test("seeds cost nothing, hurt the slug, and kill it after enough hits", () => {
    const before = world({
      farm: { ...night, slugs: [aSlug({ x: 4, z: -8 })] },
      one: { x: 0, z: -8, angle: 0, tool: "shooter" },
      two: away,
    });
    const shots = SLUG.hp / SHOOTER.damage;

    const firing = applyAction(before, 0, { type: "shoot", down: true });
    const after = run(firing, shots * SHOOTER.cooldown + 0.5);

    expect(after.farm.slugs).toEqual([]);
    expect(total(after.farm.byproducts)).toBe(START_AMMO);
  });

  test("a quick tap fires exactly one seed, even if it ends before the next tick", () => {
    const before = world({ farm: night, one: { tool: "shooter" }, two: away });

    const tapped = applyAction(applyAction(before, 0, { type: "shoot", down: true }), 0, { type: "shoot", down: false });
    const after = run(tapped, 1);

    expect(after.events.filter((event) => event.type === "shot")).toHaveLength(1);
  });

  test("the shooter still fires with no byproducts left", () => {
    const before = world({ farm: { ...night, byproducts: NO_CROPS }, one: { tool: "shooter" }, two: away });

    const after = run(applyAction(before, 0, { type: "shoot", down: true }), 1);

    expect(after.events.filter((event) => event.type === "shot").length).toBeGreaterThan(0);
    expect(total(after.farm.byproducts)).toBe(0);
  });
});

describe("going down and getting back up", () => {
  const night = { phase: "night", secondsLeft: NIGHT_SECONDS } as const;

  test("a bold slug's lunges bring a player down, and they stop shooting", () => {
    const before = world({ farm: { ...night, slugs: [aSlug({ temper: "bold" })] }, one: { x: 1.5, z: 0, firing: true }, two: { x: 11, z: -11 } });

    const after = run({ ...before, farm: { ...before.farm, byproducts: NO_CROPS } }, 10);

    expect(player(after, 0)).toMatchObject({ hp: 0, firing: false });
    expect(after.farm.phase).toBe("night");
  });

  test("holding interact next to a downed partner revives them after two seconds", () => {
    const before = applyAction(world({ farm: night, two: { hp: 0 } }), 0, { type: "interact", down: true, tile: null, dish: null });

    expect(player(run(before, REVIVE_SECONDS - 0.2), 1).hp).toBe(0);
    expect(player(run(before, REVIVE_SECONDS + 0.1), 1).hp).toBe(REVIVED_HP);
  });

  test("letting go early starts the revive over", () => {
    const holding = applyAction(world({ farm: night, two: { hp: 0 } }), 0, { type: "interact", down: true, tile: null, dish: null });
    const released = applyAction(run(holding, 1.5), 0, { type: "interact", down: false, tile: null, dish: null });

    expect(player(run(released, 0.1), 1).revive).toBe(0);
  });

  test("both players down ends the night early and costs extra crops, but never the day count", () => {
    const planted = tiles(...Array.from({ length: 6 }, (_, index) => [index, young] as [number, Tile]));
    const before = world({ farm: { ...night, tiles: planted }, one: { hp: 0 }, two: { hp: 0 } });

    const after = run(before, LAST_FALL_SECONDS + 0.1);

    expect(after.farm).toMatchObject({ phase: "morning", day: 2 });
    expect(after.farm.tiles.filter((tile) => tile.crop).length).toBe(6 - BOTH_DOWN_CROPS_LOST);
    expect(after.farm.report.trampled).toBe(BOTH_DOWN_CROPS_LOST);
  });
});
