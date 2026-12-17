import { expect, test } from "vitest";
import { applyAction } from "./actions";
import { tileCenter } from "./field";
import type { Farm, Player, Point } from "./state";
import { aCrow, aSlug, bareFarm, run, testWorld } from "./testWorld";
import { FARM_HALF_SIZE, KITCHEN, PING_COOLDOWN } from "./tuning";

const ping = ({ x, z }: Point) => ({ type: "ping", x, z }) as const;
const near = ({ x, z }: Point) => ({ x: x + 0.5, z: z - 0.5 });
const tiles = bareFarm().tiles.map((tile, index) => (index === 8 ? { ...tile, crop: "tomato" as const } : tile));
const lawn = { x: -3, z: 9 };

/** What player one's ping at `spot` turns out to mean. */
function meaning(spot: Point, farm: Partial<Farm> = {}, two: Partial<Player> = {}) {
  return applyAction(testWorld({ farm: { tiles, ...farm }, two }), 0, ping(spot)).events.at(-1);
}

test("a ping means whatever it points at, and sits right on it", () => {
  expect(meaning(near(KITCHEN.stoves[1]))).toEqual({ type: "pinged", slot: 0, kind: "stove", id: 1, ...KITCHEN.stoves[1] });
  expect(meaning(near(KITCHEN.crate))).toEqual({ type: "pinged", slot: 0, kind: "crate", id: null, ...KITCHEN.crate });
  expect(meaning(tileCenter(8))).toEqual({ type: "pinged", slot: 0, kind: "crop", id: 8, ...tileCenter(8) });
  expect(meaning(near(lawn), {}, { ...lawn, hp: 0 })).toEqual({ type: "pinged", slot: 0, kind: "partner", id: 1, ...lawn });
  expect(meaning(near(lawn), { crows: [aCrow({ id: 7, ...lawn })] })).toEqual({ type: "pinged", slot: 0, kind: "enemy", id: 7, ...lawn });
  expect(meaning(lawn)).toEqual({ type: "pinged", slot: 0, kind: "place", id: null, ...lawn });
});

test("someone who is down means themselves, wherever they point", () => {
  const world = testWorld({ one: { ...lawn, hp: 0 }, farm: { slugs: [aSlug(tileCenter(8))] } });

  expect(applyAction(world, 0, ping(tileCenter(8))).events.at(-1)).toEqual({ type: "pinged", slot: 0, kind: "partner", id: 0, ...lawn });
});

test("bare soil and a partner who is fine are just places", () => {
  expect(meaning(tileCenter(9))).toMatchObject({ kind: "place" });
  expect(meaning(lawn, {}, { ...lawn, hp: 10 })).toMatchObject({ kind: "place" });
});

test("a slug on a crop is the news, not the crop", () => {
  expect(meaning(tileCenter(8), { slugs: [aSlug({ id: 5, ...tileCenter(8) })] })).toMatchObject({ kind: "enemy", id: 5 });
});

test("a spot far off the farm is moved to its edge", () => {
  expect(meaning({ x: 1e300, z: -50 })).toMatchObject({ kind: "place", x: FARM_HALF_SIZE, z: -FARM_HALF_SIZE });
});

test("each player has to wait a moment between pings, but not for the other", () => {
  const first = applyAction(testWorld(), 0, ping(lawn));

  expect(applyAction(first, 0, ping(lawn))).toBe(first);
  expect(applyAction(first, 1, ping(lawn)).events).toHaveLength(2);
  expect(applyAction(run(first, PING_COOLDOWN + 0.1), 0, ping(lawn)).events).toHaveLength(2);
});

test("works while downed, in the morning, and alone", () => {
  for (const world of [testWorld({ one: { hp: 0 } }), testWorld({ farm: { phase: "morning" } }), { ...testWorld(), players: testWorld().players.slice(0, 1) }]) {
    const pinged = applyAction(world, 0, ping(lawn));
    expect(pinged.events).toHaveLength(1);
    expect(applyAction(run(pinged, PING_COOLDOWN + 0.1), 0, ping(lawn)).events).toHaveLength(2);
  }
});
