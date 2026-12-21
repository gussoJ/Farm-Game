import { describe, expect, test } from "vitest";
import { applyAction } from "./actions";
import { harvestAt, ripeInReach, rowOf, startPicking, stepPickers, stopPicking } from "./harvest";
import { qualities } from "./quality";
import { EMPTY_TILE, type GameEvent, NO_OUTFIT, type Tile, type World } from "./state";
import { playerIn, testWorld } from "./testWorld";
import { CROPS, GIANT_BYPRODUCTS, PICK, SOIL, TILE_COUNT } from "./tuning";
import { tileCenter } from "./world";

const ripe = (crop: "carrot" | "tomato", change: Partial<Tile> = {}): Tile => ({ ...EMPTY_TILE, crop, grown: CROPS[crop].days, ...change });
const near = tileCenter(5);
function field(...placed: readonly [number, Tile][]): World {
  const tiles = Array.from({ length: TILE_COUNT }, (_, index) => placed.find(([at]) => at === index)?.[1] ?? EMPTY_TILE);
  return testWorld({ farm: { tiles }, one: { x: near.x, z: near.z } });
}
const harvested = (world: World) => world.events.filter((event): event is Extract<GameEvent, { type: "harvested" }> => event.type === "harvested");

describe("picking", () => {
  test("needs no aim: the nearest ripe crop in reach comes first", () => {
    const world = field([5, ripe("carrot")], [0, ripe("carrot")], [6, { ...EMPTY_TILE, crop: "carrot" }]);
    expect(ripeInReach(world, playerIn(world, 0), null)).toBe(5);
    expect(ripeInReach(world, playerIn(world, 0), 0)).toBe(0);
    expect(ripeInReach(world, playerIn(world, 0), 6)).toBe(5);
  });

  test("keeps the quality, and tires the soil when the same crop grew there before", () => {
    const world = harvestAt(field([5, ripe("carrot", { quality: "good", last: "carrot" })], [6, ripe("carrot", { last: "tomato" })]), 0, 5);
    expect(qualities(world.farm, "carrot")).toMatchObject({ good: 1 });
    expect(world.farm.tiles[5]).toEqual({ ...EMPTY_TILE, soil: SOIL.start - SOIL.tired, last: "carrot" });
    const other = harvestAt(world, 0, 6);
    expect(other.farm.tiles[6]).toMatchObject({ crop: null, soil: SOIL.start, last: "carrot" });
  });

  test("a twin gives two crops and a giant four times the tops", () => {
    const twin = harvestAt(field([5, ripe("carrot", { surprise: "twin" })]), 0, 5);
    expect(twin.farm.crops.carrot - testWorld().farm.crops.carrot).toBe(2);
    const giant = harvestAt(field([5, ripe("carrot", { surprise: "giant" })]), 0, 5);
    expect(giant.farm.byproducts.carrot - testWorld().farm.byproducts.carrot).toBe(CROPS.carrot.byproduct * GIANT_BYPRODUCTS);
  });

  test("three or more ripe crops of a kind side by side in a row come up together", () => {
    const world = field([4, ripe("carrot")], [5, ripe("carrot")], [6, ripe("carrot")], [7, ripe("tomato")], [9, ripe("carrot")]);
    expect(rowOf(world, 5)).toEqual([4, 5, 6]);
    expect(rowOf(world, 9)).toEqual([9]);
    expect(harvested(harvestAt(world, 0, 4)).map(({ tile }) => tile)).toEqual([4, 5, 6]);
    expect(rowOf(field([4, ripe("carrot")], [5, ripe("carrot")], [7, ripe("carrot")]), 4)).toEqual([4]);
  });

  test("held E picks the next ripe crop in reach every moment, climbing the scale, with an extra top on every third", () => {
    let world = startPicking(field([4, ripe("carrot")], [5, ripe("tomato")], [6, ripe("carrot")], [1, ripe("tomato")]), playerIn(field(), 0), 5);
    for (let tick = 0; tick < 40; tick += 1) world = stepPickers(world, 0.05);
    const picks = harvested(world);
    expect(picks.map(({ note }) => note)).toEqual([0, 1, 2, 3]);
    expect(picks.map(({ extra }) => extra)).toEqual([0, 0, 1, 0]);
  });

  test("hands taken by a dish or a pot stop the picking, as if E were let go", () => {
    const world = field([5, ripe("carrot")], [6, ripe("tomato")], [1, ripe("tomato")]);
    const picking = startPicking(world, playerIn(world, 0), 5);
    const dish = { ...picking, players: picking.players.map((each) => (each.slot === 0 ? { ...each, carrying: { dish: "soup", cooked: true } as const } : each)) };
    const pot = { ...picking, players: picking.players.map((each) => (each.slot === 0 ? { ...each, chopping: { dish: "soup", seconds: 0 } as const } : each)) };
    for (const busy of [dish, pot]) {
      let later: World = busy;
      for (let tick = 0; tick < 20; tick += 1) later = stepPickers(later, 0.05);
      expect(harvested(later).map(({ tile }) => tile)).toEqual([5]);
      expect(later.farm.pickers.every(({ holding }) => !holding)).toBe(true);
    }
  });

  test("presses during the moment between picks pick nothing at once, then the crop pressed on, even after E was let go", () => {
    const world = field([5, ripe("carrot")], [6, ripe("tomato")], [1, ripe("tomato")], [4, ripe("tomato")]);
    let tapped = startPicking(world, playerIn(world, 0), 5);
    for (let press = 0; press < 20; press += 1) tapped = stopPicking(startPicking(tapped, playerIn(world, 0), 6), 0);
    expect(harvested(tapped)).toHaveLength(1);
    let later = tapped;
    for (let tick = 0; tick < 20; tick += 1) later = stepPickers(later, 0.05);
    expect(harvested(later).map(({ tile }) => tile)).toEqual([5, 6]);
  });

  test("a quick press on the next crop keeps the streak; a slow one starts over", () => {
    const world = field([5, ripe("carrot")], [6, ripe("tomato")], [9, ripe("tomato")]);
    const once = stopPicking(startPicking(world, playerIn(world, 0), 5), 0);
    const quick = startPicking(stepPickers(once, 1), playerIn(world, 0), 6);
    expect(harvested(quick).at(-1)?.note).toBe(1);
    let slow = once;
    for (let tick = 0; tick < 3; tick += 1) slow = stepPickers(slow, PICK.streakSeconds);
    expect(slow.farm.pickers).toEqual([]);
    expect(harvested(startPicking(slow, playerIn(world, 0), 6)).at(-1)?.note).toBe(0);
  });
});

describe("picking with own ammunition", () => {
  test("a crop picked by the second seat gives its tops to the second seat only", () => {
    const tiles = field([5, ripe("carrot")]).farm.tiles;
    const world = testWorld({ farm: { tiles }, two: { x: near.x, z: near.z } });

    const after = applyAction(world, 1, { type: "interact", down: true, tile: 5, dish: null });

    expect(after.farm.second.byproducts.carrot - world.farm.second.byproducts.carrot).toBe(CROPS.carrot.byproduct);
    expect(after.farm.byproducts).toBe(world.farm.byproducts);
  });

  test("held E by the second seat puts the tops into the second seat's own ammunition only", () => {
    const tiles = field([5, ripe("carrot")]).farm.tiles;
    const kit = { weapons: { crossbow: 0, mortar: 0, blunderbuss: 0 }, byproducts: { carrot: 0, tomato: 0, pumpkin: 0, mushroom: 0 }, bigCan: 0, outfit: NO_OUTFIT };
    const picker = { slot: 1, holding: true, wait: 0, streak: 0, since: 0, queued: null } as const;
    const world = testWorld({ farm: { tiles, pickers: [picker], second: kit }, two: { x: near.x, z: near.z } });

    const after = stepPickers(world, 0.05);

    expect(after.farm.second.byproducts.carrot).toBe(CROPS.carrot.byproduct);
    expect(after.farm.byproducts).toBe(world.farm.byproducts);
  });
});
