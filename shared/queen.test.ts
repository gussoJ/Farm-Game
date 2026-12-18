import { describe, expect, test } from "vitest";
import { strikeEnemy } from "./hits";
import { stepWorld } from "./simulation";
import { queenAt } from "./squads";
import type { Gun, Tile, World } from "./state";
import { bareFarm, QUIET_NIGHT, testWorld } from "./testWorld";
import { CROW, ELITE_REWARD, QUEEN, TICK_HZ } from "./tuning";

const SEED: Gun = { damage: 5, cooldown: 0.3, pierces: false, splash: 0, slowSeconds: 0 };
const away = { x: 11, z: -11 };
const carrot: Tile = { crop: "carrot", grown: 2, watered: false };
const field = bareFarm().tiles.map((tile, index) => (index < 5 ? carrot : tile));

function haunted(changes: Partial<ReturnType<typeof queenAt>> = {}): World {
  return testWorld({ farm: { ...QUIET_NIGHT, tiles: field, crows: [{ ...queenAt(7, { x: -15, z: 0 }, CROW.height), ...changes }] }, one: away, two: { x: -11, z: 11 } });
}
function film(start: World, seconds: number): readonly World[] {
  const frames = [start];
  for (let tick = 0; tick < seconds * TICK_HZ; tick += 1) frames.push(stepWorld({ ...(frames.at(-1) ?? start), events: [] }, 1 / TICK_HZ));
  return frames;
}

describe("the Magpie Queen", () => {
  test("marks three crops at once and takes all three in one pass, never landing", () => {
    const frames = film(haunted({ hp: QUEEN.hp - 1 }), 30);
    const events = frames.flatMap((frame) => frame.events);
    const firstStole = events.findIndex((event) => event.type === "stole");

    expect(events.slice(0, firstStole).filter((event) => event.type === "marked")).toHaveLength(QUEEN.marks);
    expect(events.filter((event) => event.type === "stole")).toHaveLength(QUEEN.marks);
    expect(frames.every((frame) => frame.farm.crows.every((crow) => crow.height > 0.5))).toBe(true);
    expect(frames.some((frame) => frame.farm.crows.some((crow) => crow.act === "peck"))).toBe(false);
  });

  test("comes round for a second pass when nobody hit her on the first, so a pair always gets to meet her", () => {
    const stolen = film(haunted(), 60).flatMap((frame) => frame.events).filter((event) => event.type === "stole");

    expect(stolen).toHaveLength(field.filter((tile) => tile.crop).length);
  });

  test("leaves after her pass once she has been hit", () => {
    const stolen = film(haunted({ hp: QUEEN.hp - 1 }), 60).flatMap((frame) => frame.events).filter((event) => event.type === "stole");

    expect(stolen).toHaveLength(QUEEN.marks);
  });

  test("is not scared off by a hit, unlike a crow", () => {
    const world = haunted({ act: "mark", height: CROW.markHeight, marks: [0, 1, 2], target: 0 });
    const [queen] = world.farm.crows;
    const { farm } = strikeEnemy(world.farm, world.players, queen?.id ?? 0, { gun: SEED, angle: 0, slot: 0 });

    expect(farm.crows[0]?.act).toBe("mark");
  });

  test("shot down, pays what an elite is worth", () => {
    const world = haunted({ act: "mark", height: CROW.markHeight, marks: [0, 1, 2], target: 0 });
    const [queen] = world.farm.crows;

    const { farm } = strikeEnemy(world.farm, world.players, queen?.id ?? 0, { gun: { ...SEED, damage: QUEEN.hp }, angle: 0, slot: 0 });

    expect(farm.crows).toHaveLength(0);
    expect(farm.money).toBe(world.farm.money + ELITE_REWARD.money);
  });

  test("at half health hangs still and low a moment, then calls two crows", () => {
    const start = haunted({ act: "circle", x: 0, z: 8, hp: QUEEN.hp / 2 });
    const frames = film(start, QUEEN.callSeconds + 0.5);
    const calling = frames.slice(1, QUEEN.callSeconds * TICK_HZ - 1).map((frame) => frame.farm.crows[0]);

    expect(calling.every((queen) => queen?.act === "call" && Math.hypot(queen.x - 0, queen.z - 8) < 0.01)).toBe(true);
    expect(frames.flatMap((frame) => frame.events).filter((event) => event.type === "called")).toHaveLength(1);
    expect(frames.at(-1)?.farm.crows).toHaveLength(1 + QUEEN.calls);
    expect(frames.at(-1)?.farm.crows[0]?.called).toBe(true);
  });
});
