import { describe, expect, test } from "vitest";
import { applyAction } from "./actions";
import { endNight } from "./phases";
import { routeTo } from "./route";
import { EMPTY_TILE, type Farm, newFarm, NO_LAND } from "./state";
import { aStructure, playerIn, run, testWorld } from "./testWorld";
import { BARN, CHOP_SECONDS, CLEARING, KITCHEN, LAND, WINDMILL_COMPOST } from "./tuning";
import { closedLand, entrancesFor, EVERY_LAND, fenceFor, isOpen, PLOTS, squareAt, tileCenter, zoneOfTile } from "./world";
import { solidsOf } from "./structures";
import { slide, walk } from "./movement";

const at = (point: { x: number; z: number }) => ({ x: point.x, z: point.z });
const firstOf = (zone: string) => PLOTS.find((plot) => plot.zone === zone)?.first ?? -1;
const hold = (tile: number | null) => ({ type: "interact", down: true, tile, dish: null }) as const;
const letGo = { type: "interact", down: false, tile: null, dish: null } as const;

describe("buying land", () => {
  test("costs its price, at its sign, by day, once", () => {
    const world = testWorld({ farm: { phase: "day", money: 9999 }, one: at(LAND.south.sign) });
    const bought = applyAction(world, 0, { type: "buyLand", land: "south" });
    expect(bought.farm).toMatchObject({ money: 9999 - LAND.south.price, land: { ...NO_LAND, south: true } });
    expect(bought.events).toContainEqual({ type: "boughtLand", slot: 0, land: "south" });
    expect(applyAction({ ...bought, farm: { ...bought.farm, money: 999 } }, 0, { type: "buyLand", land: "south" }).farm.money).toBe(999);
  });

  test("is refused far from the sign, at night or without the money", () => {
    const action = { type: "buyLand", land: "east" } as const;
    const rich = { phase: "day", money: 9999 } as const;
    expect(applyAction(testWorld({ farm: rich, one: { x: 0, z: 0 } }), 0, action).farm.land.east).toBe(false);
    expect(applyAction(testWorld({ farm: { ...rich, phase: "night" }, one: at(LAND.east.sign) }), 0, action).farm.land.east).toBe(false);
    expect(applyAction(testWorld({ farm: { ...rich, money: LAND.east.price - 1 }, one: at(LAND.east.sign) }), 0, action).farm.land.east).toBe(false);
  });

  test("is refused at dusk, when the night's ways in are already planned from the land owned", () => {
    const action = { type: "buyLand", land: "west" } as const;
    const dusk = testWorld({ farm: { phase: "dusk", money: 9999 }, one: at(LAND.west.sign) });
    expect(applyAction(dusk, 0, action)).toBe(dusk);
    expect(applyAction(testWorld({ farm: { phase: "morning", money: 9999 }, one: at(LAND.west.sign) }), 0, action).farm.land.west).toBe(true);
  });
});

describe("the fence and the ways in follow the land", () => {
  test("the home farm has six ways in; all land has nine, none of them between two pieces of it", () => {
    expect(entrancesFor()).toHaveLength(6);
    expect(entrancesFor(EVERY_LAND)).toHaveLength(9);
    expect(entrancesFor(EVERY_LAND).every(({ zone }) => zone !== "home")).toBe(true);
  });

  test("slugs walk from the paddock to the home field once the fence between is gone", () => {
    const from = tileCenter(firstOf("south"));
    const to = { x: 0, z: 0 };
    const fenced = routeTo(from, to).length;
    const open = routeTo(from, to, { ...NO_LAND, south: true }).length;
    expect(open).toBeCloseTo(Math.hypot(from.x, from.z), 1);
    expect(fenced).toBeGreaterThan(open);
    expect(fenceFor({ ...NO_LAND, south: true }).length).not.toBe(fenceFor().length);
  });

  test("players walk onto land they own, and stop at the edge of land they do not", () => {
    const owned: Farm["land"] = { ...NO_LAND, east: true };
    const east = { x: 1, z: 0 } as const;
    expect(walk({ x: 17, z: 0 }, east, 5, 1, solidsOf({ structures: [], land: owned })).x).toBeCloseTo(22, 1);
    expect(walk({ x: 17, z: 0 }, east, 5, 1, solidsOf({ structures: [], land: NO_LAND })).x).toBeCloseTo(18, 2);
    expect(closedLand(EVERY_LAND)).toEqual([]);
  });

  test("nobody is pushed out between two pieces of closed land at a corner of the farm", () => {
    const solids = solidsOf({ structures: [], land: NO_LAND });

    for (const [x, z] of [[1, 1], [-1, 1], [1, -1], [-1, -1]] as const) {
      for (const by of [{ x: 0.02, z: 0.2 }, { x: 0.2, z: 0.02 }, { x: 0.2, z: 0.2 }]) {
        expect(isOpen(slide({ x: 17.99 * x, z: 14.99 * z }, { x: by.x * x, z: by.z * z }, solids), NO_LAND)).toBe(true);
      }
    }
  });

  test("nobody is pushed out past a wall that stands in a corner between bought land and closed land", () => {
    const land = { ...NO_LAND, west: true };
    const wall = aStructure({ square: squareAt({ x: -17.5, z: 14.7 }) ?? -1 });

    const after = slide({ x: -18.5876, z: 14.9999 }, { x: 0.36, z: 0.36 }, solidsOf({ structures: [wall], land }));

    expect(isOpen(after, land)).toBe(true);
    // It still slides along the edge as far as the wall lets it.
    expect(after.x).toBeCloseTo(-18.551, 3);
  });

  test("nor round the same corner from its other side", () => {
    const land = { ...NO_LAND, west: true, south: true };
    const wall = aStructure({ square: squareAt({ x: -18.9, z: 14.7 }) ?? -1 });

    expect(isOpen(slide({ x: -17.9, z: 15.76 }, { x: -0.3, z: -0.71 }, solidsOf({ structures: [wall], land })), land)).toBe(true);
  });
});

describe("the east field", () => {
  const tile = firstOf("east");
  const near = { ...tileCenter(tile), x: tileCenter(tile).x - 1 };
  const wild = newFarm(1).tiles;
  const owned = { phase: "day", tiles: wild, land: { ...NO_LAND, east: true } } as const;

  test("is overgrown and cannot be sown until cleared", () => {
    const world = testWorld({ farm: { ...owned }, one: near });
    expect(world.farm.tiles[tile]?.overgrown).toBe(true);
    expect(applyAction(world, 0, { type: "use", tool: "seeds", tile, crop: "carrot" }).farm.tiles[tile]?.crop).toBeNull();
  });

  test("a tile is cleared by holding E for a second, and letting go early leaves it", () => {
    const start = applyAction(testWorld({ farm: owned, one: near }), 0, hold(tile));
    expect(run(start, CLEARING.seconds + 0.1).farm.tiles[tile]?.overgrown).toBe(false);
    const early = applyAction(run(start, CLEARING.seconds / 2), 0, letGo);
    expect(run(early, CLEARING.seconds).farm.tiles[tile]?.overgrown).toBe(true);
  });

  test("cannot be cleared before it is bought", () => {
    const start = applyAction(testWorld({ farm: { phase: "day", tiles: wild }, one: near }), 0, hold(tile));
    expect(run(start, CLEARING.seconds + 0.1).farm.tiles[tile]?.overgrown).toBe(true);
  });
});

describe("dawn on the land", () => {
  const night = (land: Farm["land"]) => testWorld({ farm: { phase: "night", land, compost: 0 } });

  test("the woodland's beds grow mushrooms by themselves, ripe every second day", () => {
    const beds = (farm: Farm) => farm.tiles.filter((_, index) => zoneOfTile(index) === "west");
    let world = night({ ...NO_LAND, west: true });
    world = endNight(world, 0);
    expect(beds(world.farm).every((tile) => tile.crop === "mushroom" && tile.watered)).toBe(true);
    world = endNight(endNight(world, 0), 0);
    expect(beds(world.farm).every((tile) => tile.crop === "mushroom" && tile.grown === 2)).toBe(true);
    expect(beds(endNight(night(NO_LAND), 0).farm).every((tile) => tile.crop === null)).toBe(true);
  });

  test("the windmill leaves compost each morning", () => {
    expect(endNight(night({ ...NO_LAND, north: true }), 0).farm.compost).toBe(WINDMILL_COMPOST);
    expect(endNight(night(NO_LAND), 0).farm.compost).toBe(0);
  });

  test("puffballs in the paddock are grown a day sooner", () => {
    const paddock = firstOf("south");
    const tiles = testWorld().farm.tiles.map((tile, index) =>
      index === paddock || index === 0 ? { ...EMPTY_TILE, guard: { kind: "puffball" as const, uses: 1 }, watered: true } : tile,
    );
    const after = endNight(testWorld({ farm: { phase: "night", tiles, land: { ...NO_LAND, south: true } } }), 0);
    expect(after.farm.tiles[paddock]?.grown).toBe(2);
    expect(after.farm.tiles[0]?.grown).toBe(1);
  });
});

test("a player who walks off stops clearing", () => {
  const tile = firstOf("east");
  const world = applyAction(testWorld({ farm: { phase: "day", land: { ...NO_LAND, east: true } }, one: { ...tileCenter(tile), x: tileCenter(tile).x - 1 } }), 0, hold(tile));
  const away = { ...world, players: world.players.map((each) => (each.slot === 0 ? { ...each, x: 0, z: 0 } : each)) };
  expect(run(away, 0.1).farm.clearing).toEqual([]);
  expect(playerIn(away, 0).hp).toBeGreaterThan(0);
});

describe("the barn's kitchen corner", () => {
  const north = { phase: "day", land: { ...NO_LAND, north: true }, crops: { carrot: 9, tomato: 0, pumpkin: 0, mushroom: 0 } } as const;

  test("chops and cooks there once the north grounds are bought, while the kitchen's board is in use", () => {
    const world = testWorld({ farm: north, one: { x: BARN.board.x, z: BARN.board.z + 0.8 }, two: { ...KITCHEN.board, z: KITCHEN.board.z + 0.8, chopping: { dish: "soup", seconds: 0 } } });
    const chopped = run(applyAction(world, 0, { type: "interact", down: true, tile: null, dish: "soup" }), CHOP_SECONDS + 0.1);
    expect(playerIn(chopped, 0).carrying).toMatchObject({ dish: "soup", cooked: false });
    const atStove = { ...chopped, players: chopped.players.map((each) => (each.slot === 0 ? { ...each, x: BARN.stove.x, z: BARN.stove.z + 0.8 } : each)) };
    expect(applyAction(atStove, 0, { type: "interact", down: true, tile: null, dish: null }).farm.stoves[2]).toMatchObject({ dish: "soup" });
  });

  test("does nothing before", () => {
    const world = testWorld({ farm: { ...north, land: NO_LAND }, one: { x: BARN.board.x, z: BARN.board.z + 0.8 } });
    expect(playerIn(run(applyAction(world, 0, { type: "interact", down: true, tile: null, dish: "soup" }), CHOP_SECONDS + 0.1), 0).carrying).toBeNull();
  });
});
