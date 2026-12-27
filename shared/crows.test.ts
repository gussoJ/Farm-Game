import { describe, expect, test } from "vitest";
import { mostValuable } from "./crows";
import { tileCenter } from "./field";
import { strikeEnemy } from "./hits";
import { nextRandom } from "./random";
import { stepWorld } from "./simulation";
import { queenAt } from "./squads";
import { EMPTY_TILE, type Crow, type Gun, type Player, type Tile, type World } from "./state";
import { aCrow, bareFarm, playerIn, QUIET_NIGHT, run, testWorld } from "./testWorld";
import { CROW, PLAYER_MAX_HP, TICK_HZ } from "./tuning";

const SEED: Gun = { damage: 5, cooldown: 0.3, pierces: false, splash: 0, slowSeconds: 0 };
const away = { x: 11, z: -11 };
const pumpkin: Tile = { ...EMPTY_TILE, crop: "pumpkin", grown: 3, watered: false };
const carrot: Tile = { ...EMPTY_TILE, crop: "carrot", grown: 1, watered: false };
/** A cheap carrot on tile 0 and a nearly grown pumpkin on tile 9. */
const field = bareFarm().tiles.map((tile, index) => (index === 0 ? carrot : index === 9 ? pumpkin : tile));

function haunted(crow: Partial<Crow>, one: Partial<Player> = away, tiles: readonly Tile[] = field): World {
  return testWorld({ farm: { ...QUIET_NIGHT, tiles, crows: [aCrow({ x: -15, z: 0, ...crow })] }, one, two: away });
}
function film(start: World, seconds: number): readonly World[] {
  const frames = [start];
  for (let tick = 0; tick < seconds * TICK_HZ; tick += 1) frames.push(stepWorld({ ...(frames.at(-1) ?? start), events: [] }, 1 / TICK_HZ));
  return frames;
}
const crowIn = (world: World): Crow => {
  const [crow] = world.farm.crows;
  if (!crow) throw new Error("no crow");
  return crow;
};
const scared = (world: World, id: number) => ({ ...world, farm: strikeEnemy(world.farm, world.players, id, { gun: SEED, angle: 0, slot: 0 }).farm });
const hit = (world: World) => scared(world, crowIn(world).id);
/** Done circling: it chooses its crop on the next tick. */
const ready = (changes: Partial<Crow> = {}) => aCrow({ x: CROW.circleRadius, z: 0, act: "circle", since: CROW.circleSeconds, hp: 100, ...changes });
const raided = (crows: readonly Crow[], tiles: readonly Tile[], random: number) => testWorld({ farm: { ...QUIET_NIGHT, tiles, crows, random }, one: away, two: away });
const tick = (world: World) => stepWorld({ ...world, events: [] }, 1 / TICK_HZ);
/** Which crow marked which crop in this tick. */
function marked(world: World): { readonly id: number; readonly tile: number } {
  const [event] = world.events.flatMap((each) => (each.type === "marked" ? [each] : []));
  if (!event) throw new Error("no crow marked a crop");
  return event;
}
/** Plays on until a crow marks a crop. */
function untilMarked(start: World): World {
  let world = tick(start);
  for (let ticks = 0; ticks < 20 * TICK_HZ && !world.events.some((event) => event.type === "marked"); ticks += 1) world = tick(world);
  return world;
}
const cropsOn = (...planted: readonly number[]) => bareFarm().tiles.map((tile, index) => (planted.includes(index) ? carrot : tile));
const SEEDS = Array.from({ length: 200 }, (_, seed) => seed * 7919 + 1);
/** Two crows take turns: the one that marked is scared off, and the other is round again. Says who went for what, turn by turn. */
function turns(tiles: readonly Tile[], seed: number, count: number): readonly { readonly id: number; readonly tile: number }[] {
  const went: { readonly id: number; readonly tile: number }[] = [];
  let world = raided([ready({ id: 2 }), ready({ id: 5, x: -CROW.circleRadius })], tiles, seed);
  for (let turn = 0; turn < count; turn += 1) {
    world = tick(world);
    const { id } = marked(world);
    went.push(marked(world));
    const crows = scared(world, id).farm.crows.map((crow) => (crow.id === id ? crow : ready({ id: crow.id, x: crow.x, last: crow.last })));
    world = { ...world, farm: { ...world.farm, crows } };
  }
  return went;
}

describe("a crow", () => {
  test("the crop worth most is the one whose price times how far it has grown is highest", () => {
    expect(mostValuable({ tiles: field })).toBe(9);
    expect(mostValuable(bareFarm())).toBeNull();
  });

  test("arrives, circles, marks a crop, dives, pecks, and carries it off the farm", () => {
    const frames = film(haunted({}), 30);
    const events = frames.flatMap((frame) => frame.events);
    const acts = [...new Set(frames.flatMap((frame) => frame.farm.crows.map((crow) => crow.act)))];

    expect(acts).toEqual(["arrive", "circle", "mark", "dive", "peck", "carry"]);
    expect(events.map((event) => event.type).filter((type) => ["marked", "dived", "stole", "escaped"].includes(type))).toEqual(["marked", "dived", "stole", "escaped"]);
    const { tile } = marked({ ...haunted({}), events });
    expect([0, 9]).toContain(tile);
    expect(events).toContainEqual(expect.objectContaining({ type: "stole", id: 2, tile }));
    const last = frames.at(-1) ?? frames[0];
    expect(last?.farm).toMatchObject({ crows: [], report: { eaten: 1 } });
    expect(last?.farm.tiles[tile]?.crop).toBeNull();
  });

  test("marks its crop well before it dives, so there is time to react", () => {
    const frames = film(haunted({}), 20);
    const marking = frames.filter((frame) => frame.farm.crows[0]?.act === "mark");

    expect(marking.length / TICK_HZ).toBeCloseTo(CROW.markSeconds, 1);
  });

  test("drops what it carries when hit, and the crop lands in the farm's harvest", () => {
    const carrying = haunted({ ...tileCenter(9), act: "carry", loot: "pumpkin", full: true, height: CROW.carryHeight, hp: CROW.hp * 3 });

    const after = hit(carrying);

    expect(after.farm.crops.pumpkin).toBe(carrying.farm.crops.pumpkin + 1);
    expect(crowIn(after)).toMatchObject({ act: "leave", loot: null });
    expect(run(after, 15).farm.report.eaten).toBe(0);
  });

  test("flees when hit before its theft, comes back, and gives up after the second time", () => {
    const circling = haunted({ x: CROW.circleRadius, z: 0, act: "circle", hp: 100 });

    const once = hit(circling);
    expect(crowIn(once)).toMatchObject({ act: "flee", scares: 1 });
    expect(crowIn(run(once, CROW.fleeSeconds + 0.1)).act).toBe("arrive");
    expect(crowIn(hit(hit(once))).act).toBe("flee");
    expect(crowIn(hit({ ...once, farm: { ...once.farm, crows: [{ ...crowIn(once), act: "circle", scares: CROW.tries }] } })).act).toBe("leave");
  });

  test("hurts whoever stands on the crop it dives at, but not someone who rolls", () => {
    const crop = tileCenter(9);
    const diving = haunted({ x: crop.x - 1.5, z: crop.z, act: "dive", target: 9, height: CROW.height });

    expect(playerIn(run(diving, 1), 0).hp).toBe(PLAYER_MAX_HP);
    expect(playerIn(run({ ...diving, players: diving.players.map((each) => (each.slot === 0 ? { ...each, ...crop } : each)) }, 1), 0).hp).toBeLessThan(PLAYER_MAX_HP - CROW.diveDamage / 3);
    // A dodge is safe for 0.3 s, so the crow starts close enough to land in that time.
    const close = haunted({ x: crop.x - 1.5, z: crop.z, act: "dive", target: 9, height: CROW.height });
    const onCrop = (changes: Partial<Player>) => ({ ...close, players: close.players.map((each) => (each.slot === 0 ? { ...each, ...crop, ...changes } : each)) });
    expect(playerIn(run(onCrop({}), 0.25), 0).hp).toBeLessThan(PLAYER_MAX_HP);
    expect(playerIn(run(onCrop({ roll: 1 }), 0.25), 0).hp).toBe(PLAYER_MAX_HP);
  });

  test("goes back to circling if its crop is harvested before it lands", () => {
    const diving = haunted({ x: -5, z: 0, act: "dive", target: 9 }, away, bareFarm().tiles);

    expect(crowIn(run(diving, 0.1)).act).toBe("circle");
  });

  test("with nothing left to steal, leaves for good so dawn can come", () => {
    const after = run(haunted({}, away, bareFarm().tiles), 20);

    expect(after.farm.crows).toEqual([]);
  });
});

describe("a crow choosing its crop", () => {
  test("takes any crop of a small field, each about as often as the next, whatever it is worth", () => {
    const tiles = field.map((tile, index) => (index === 3 || index === 6 ? carrot : tile));

    const chosen = SEEDS.map((seed) => marked(tick(raided([ready()], tiles, seed))).tile);

    for (const tile of [0, 3, 6, 9]) expect(chosen.filter((each) => each === tile).length).toBeGreaterThan(SEEDS.length / 8);
  });

  test("chooses the same crop for the same farm and seed, and moves the farm's random number on", () => {
    const start = raided([ready()], cropsOn(0, 3, 6, 9), 42);

    const [once, again] = [tick(start), tick(start)];

    expect(marked(once).tile).toBe(marked(again).tile);
    expect(once.farm.random).toBe(nextRandom(42)[1]);
  });

  test("scared off a crop, comes back for another one", () => {
    for (const seed of SEEDS.slice(0, 10)) {
      const first = untilMarked(raided([aCrow({ x: -15, z: 0, hp: 100 })], field, seed));
      const second = untilMarked(hit(first));

      expect(crowIn(hit(first))).toMatchObject({ act: "flee", target: null });
      expect(marked(second).tile).not.toBe(marked(first).tile);
    }
  });

  test("whose crop was picked from under it, goes for another one", () => {
    for (const seed of SEEDS.slice(0, 10)) {
      const first = untilMarked(raided([aCrow({ x: -15, z: 0 })], cropsOn(0, 4, 9), seed));
      const { tile } = marked(first);
      // Planted again at once, so only the crow's memory keeps it off this tile.
      const picked = tick({ ...first, farm: { ...first.farm, tiles: first.farm.tiles.map((each, index) => (index === tile ? EMPTY_TILE : each)) } });
      const second = untilMarked({ ...picked, farm: { ...picked.farm, tiles: cropsOn(0, 4, 9) } });

      expect(crowIn(picked)).toMatchObject({ act: "circle", target: null });
      expect(marked(second).tile).not.toBe(tile);
    }
  });

  test("two crows never go for one crop while two crops stand", () => {
    for (const seed of SEEDS) {
      const went = new Map<number, number>();
      for (const { id, tile } of turns(field, seed, 6)) {
        went.set(id, tile);
        expect(new Set(went.values()).size).toBe(went.size);
      }
      expect(went.size).toBe(2);
    }
  });

  test("with three crops and two crows, each comes back for a crop neither went for last", () => {
    for (const seed of SEEDS) {
      const went = new Map<number, number>();
      for (const { id, tile } of turns(cropsOn(0, 4, 9), seed, 6)) {
        expect([...went.values()]).not.toContain(tile);
        went.set(id, tile);
      }
    }
  });

  test("still takes the last crop left, though it went for it before and another crow did too", () => {
    for (const seed of SEEDS.slice(0, 20)) {
      const crows = [ready({ id: 2, last: 9 }), aCrow({ id: 5, act: "flee", last: 9 })];

      expect(marked(tick(raided(crows, cropsOn(9), seed)))).toEqual(expect.objectContaining({ id: 2, tile: 9 }));
    }
  });

  test("leaves the crops the Magpie Queen has marked to her, while another stands", () => {
    const queen = { ...queenAt(7, { x: -CROW.circleRadius, z: 0 }, CROW.height), act: "call" as const, target: 0, marks: [0, 9] };

    for (const seed of SEEDS) expect(marked(tick(raided([queen, ready()], cropsOn(0, 4, 9), seed))).tile).toBe(4);
  });
});

describe("a raid", () => {
  test("has its crows mark in turns, so there is always one to stop", () => {
    const start = haunted({});
    const two = { ...start.farm, crows: [aCrow({ id: 2, x: -15, z: 0 }), aCrow({ id: 5, x: 15, z: 0 })], tonight: { kind: "raid" as const, waves: [], next: 0, countdown: 0 } };
    const frames = film({ ...start, farm: two }, 20);
    const busy = (crow: Crow) => crow.act === "mark" || crow.act === "dive" || crow.act === "peck";

    expect(Math.max(...frames.map(({ farm }) => farm.crows.filter(busy).length))).toBe(1);
    expect(frames.flatMap((frame) => frame.events).filter((event) => event.type === "marked").length).toBeGreaterThanOrEqual(2);
  });
});
