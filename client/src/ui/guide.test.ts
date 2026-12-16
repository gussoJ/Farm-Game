import { describe, expect, test } from "vitest";
import { tileCenter } from "../../../shared/field";
import { viewOf } from "../../../shared/snapshot";
import { EMPTY_TILE, type Farm, NO_CROPS, NO_DISHES, newFarm, type Player, type Tile, type Tool } from "../../../shared/state";
import { playerIn, testWorld } from "../../../shared/testWorld";
import { COOK_SECONDS, CROPS, KITCHEN, SPAWN_X, WELL } from "../../../shared/tuning";
import { hintFor } from "./guide";

const start = newFarm(1);
const watered = start.tiles.map((tile) => (tile.crop ? { ...tile, watered: true } : tile));
const young: Tile = { crop: "carrot", grown: 0, watered: false };
/** The starting row watered, and a second row planted but still dry. */
const planted = watered.map((tile, index) => (index >= 6 && index < 12 ? young : tile));
const order = { soup: 1, sauce: 0, pie: 0 };

interface Case {
  farm?: Partial<Farm>;
  self?: Partial<Player>;
  partner?: Partial<Player>;
  tool?: Tool;
  hasFought?: boolean;
}
function hint({ farm = {}, self = {}, partner = {}, tool = "seeds", hasFought = false }: Case) {
  const spot = { x: SPAWN_X[0], z: -2.5 };
  const world = testWorld({ farm: { tiles: start.tiles, order, ...farm }, one: { ...spot, ...self }, two: partner });
  return hintFor(viewOf(world, 0), playerIn(world, 0), tool, hasFought);
}

describe("the first day", () => {
  test("starts with the row that is already growing", () => {
    expect(hint({})).toMatchObject({ title: "Water the carrots", detail: "Press [2], then click each plant." });
  });

  test("sends a player with an empty can to the well", () => {
    expect(hint({ self: { water: 0 } })).toMatchObject({ title: "Fill your can", goal: { x: WELL.x, z: WELL.z } });
  });

  test("then asks to plant more, then to cook", () => {
    expect(hint({ farm: { tiles: watered } })?.title).toBe("Plant more carrots");
    expect(hint({ farm: { tiles: planted } })).toMatchObject({ title: "Cook the first order", goal: KITCHEN.board });
    expect(hint({ farm: { tiles: watered, seeds: NO_CROPS } })?.title).toBe("Cook the first order");
  });

  test("leads a dish from the board to the stove to the crate", () => {
    expect(hint({ self: { carrying: { dish: "soup", cooked: false } } })).toMatchObject({ title: "Put it on a stove", goal: KITCHEN.stoves[0] });
    const busy = [{ dish: "soup", seconds: 1 }, null] as const;
    expect(hint({ farm: { stoves: busy }, self: { carrying: { dish: "soup", cooked: false } } })?.goal).toEqual(KITCHEN.stoves[1]);
    expect(hint({ self: { carrying: { dish: "soup", cooked: true } } })).toMatchObject({ title: "Put it in the crate", goal: KITCHEN.crate });
  });

  test("calls for a finished dish before anything else, but not while the partner has it covered", () => {
    expect(hint({ farm: { stoves: [null, { dish: "soup", seconds: COOK_SECONDS + 1 }] } })).toMatchObject({
      title: "Take the Carrot Soup off",
      goal: KITCHEN.stoves[1],
    });
    const cooking = { tiles: planted, stoves: [{ dish: "soup", seconds: 3 }, null] } as const;
    expect(hint({ farm: cooking })?.title).toBe("Water the new plants");
    expect(hint({ farm: { tiles: planted }, partner: { chopping: { dish: "soup", seconds: 1 } } })?.title).toBe("Water the new plants");
  });

  test("falls silent when the work is done", () => {
    const tiles = planted.map((tile) => (tile.crop ? { ...tile, watered: true } : tile));
    expect(hint({ farm: { tiles, crate: { ...NO_DISHES, soup: 1 } } })).toBeNull();
  });

  test("gives no arrow to something already in reach", () => {
    expect(hint({ self: tileCenter(0) })?.goal).toBeNull();
    expect(hint({ self: { x: 8, z: 8 } })?.goal).not.toBeNull();
  });
});

describe("the first night", () => {
  test("gets the weapon out at dusk, and explains shooting until a slug is down", () => {
    expect(hint({ farm: { phase: "dusk" } })?.detail).toBe("Press [3] for the Seed Shooter.");
    expect(hint({ farm: { phase: "dusk" }, tool: "shooter" })).toBeNull();
    expect(hint({ farm: { phase: "night" }, tool: "shooter" })?.title).toBe("Guard the plants");
    expect(hint({ farm: { phase: "night" }, tool: "shooter", hasFought: true })).toBeNull();
  });
});

describe("the second day", () => {
  const ripe = start.tiles.map((tile) => (tile.crop ? { ...tile, grown: CROPS.carrot.days } : tile));

  test("teaches the first harvest, then that plants need water every day", () => {
    expect(hint({ farm: { day: 2, tiles: ripe } })?.title).toBe("The carrots are ripe");
    const dry = [...ripe.slice(0, 6), young, ...ripe.slice(7)];
    const report = { ...start.report, harvested: 1 };
    expect(hint({ farm: { day: 2, tiles: dry, report } })?.title).toBe("Water every day");
    expect(hint({ farm: { day: 2, tiles: [...dry.slice(0, 7), { ...young, watered: true }, ...dry.slice(8)], report } })).toBeNull();
  });

  test("is the last one with hints", () => {
    expect(hint({ farm: { day: 3, tiles: ripe } })).toBeNull();
    expect(hint({ farm: { day: 3, phase: "night" } })).toBeNull();
  });
});

test("nothing is explained in the morning, to a downed player, or before the partner is here", () => {
  expect(hint({ farm: { phase: "morning" } })).toBeNull();
  expect(hint({ self: { hp: 0 } })).toBeNull();
  const alone = { ...testWorld(), players: testWorld().players.slice(0, 1) };
  expect(hintFor(viewOf(alone, 0), playerIn(alone, 0), "seeds", false)).toBeNull();
  expect(hint({ farm: { tiles: start.tiles.map(() => EMPTY_TILE), seeds: NO_CROPS, crate: { ...NO_DISHES, soup: 1 } } })).toBeNull();
});
