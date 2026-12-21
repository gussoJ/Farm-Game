import { describe, expect, test } from "vitest";
import { mostValuable } from "./crows";
import { tileCenter } from "./field";
import { strikeEnemy } from "./hits";
import { stepWorld } from "./simulation";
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
const hit = (world: World) => ({ ...world, farm: strikeEnemy(world.farm, world.players, crowIn(world).id, { gun: SEED, angle: 0, slot: 0 }).farm });

describe("a crow", () => {
  test("picks the crop worth most: its price times how far it has grown", () => {
    expect(mostValuable({ tiles: field })).toBe(9);
    expect(mostValuable(bareFarm())).toBeNull();
  });

  test("arrives, circles, marks the best crop, dives, pecks, and carries it off the farm", () => {
    const frames = film(haunted({}), 30);
    const events = frames.flatMap((frame) => frame.events);
    const acts = [...new Set(frames.flatMap((frame) => frame.farm.crows.map((crow) => crow.act)))];

    expect(acts).toEqual(["arrive", "circle", "mark", "dive", "peck", "carry"]);
    expect(events.map((event) => event.type).filter((type) => ["marked", "dived", "stole", "escaped"].includes(type))).toEqual(["marked", "dived", "stole", "escaped"]);
    expect(events).toContainEqual({ type: "marked", id: 2, tile: 9 });
    const last = frames.at(-1) ?? frames[0];
    expect(last?.farm).toMatchObject({ crows: [], report: { eaten: 1 } });
    expect(last?.farm.tiles[9]?.crop).toBeNull();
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
