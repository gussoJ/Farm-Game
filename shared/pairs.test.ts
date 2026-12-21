// Simulated pairs over ten days, to weigh what good crops are worth. Walking, the can and the nights are left out:
// the field, the kitchen, the van, the shop and the dawn are the real rules.
import { describe, expect, test } from "vitest";
import { buySeeds, DISH_IDS, seedPrice, sendVanOff, welcomeVan } from "./economy";
import { doFarm, sow } from "./farming";
import { isReady, isThirsty, tileCenter } from "./field";
import { harvestAt } from "./harvest";
import { hasCropsFor, stepKitchen, useKitchen } from "./kitchen";
import { endNight, startDayIfReady } from "./phases";
import { neighborsOf } from "./soil";
import { type CropId, type DishId, newFarm, newPlayer, NO_FINE, type Point, type Sowable, type World } from "./state";
import { playerIn } from "./testWorld";
import { CHOP_SECONDS, COMPOST, COMPOST_HEAP, COOK_SECONDS, DISHES, KITCHEN, LIKES, SOIL } from "./tuning";

const DAYS = 10;
const FARMS = [1, 2, 3, 4, 5, 6, 7, 8];
/** Dishes two players get through in a day besides the field work: a guess, the same for every pair. */
const DISHES_A_DAY = 10;
/** Tops a careful pair keeps for its weapons before making compost of the rest. */
const AMMO_KEPT = 20;
/** What the field grows once orders ask for more than soup: carrots, then tomatoes from day 2, pumpkins from day 3. */
const MIX: readonly CropId[] = ["carrot", "tomato", "carrot", "pumpkin"];

interface Pair {
  /** The crop for each empty tile, in the order the tiles are sown. */
  readonly sow: (world: World, empty: readonly number[]) => readonly [World, readonly CropId[]];
  readonly composts: boolean;
}

const moved = (world: World, to: Point): World => ({ ...world, players: world.players.map((each) => (each.slot === 0 ? { ...each, x: to.x, z: to.z } : each)) });

function wanted(day: number, count: number): readonly CropId[] {
  const mix = MIX.filter((crop) => crop === "carrot" || (crop === "tomato" ? day >= 2 : day >= 3));
  return Array.from({ length: count }, (_, index) => mix[index % mix.length] ?? "carrot");
}

/** Buys the seeds for these crops one by one while the money lasts. A crop it cannot pay for becomes a carrot. */
function buyFor(world: World, crops: readonly CropId[]): readonly [World, readonly CropId[]] {
  return crops.reduce<readonly [World, readonly CropId[]]>(([now, chosen], crop) => {
    const has = (seed: CropId) => now.farm.seeds[seed] > chosen.filter((each) => each === seed).length;
    const pick = has(crop) || now.farm.money >= seedPrice(crop) ? crop : "carrot";
    return [has(pick) ? now : buySeeds(now, 0, pick, 1), [...chosen, pick]];
  }, [world, []]);
}

/** Plants in tile order, whatever comes next in the day's mix. */
const average: Pair = { sow: (world, empty) => buyFor(world, wanted(world.farm.day, empty.length)), composts: false };
/** Carrots everywhere. */
const plain: Pair = { sow: (world, empty) => buyFor(world, empty.map(() => "carrot")), composts: false };

/** The same mix, but each crop where it has a liked neighbor, or is one, and not where it grew last. */
function arrange(world: World, empty: readonly number[], crops: readonly CropId[]): readonly CropId[] {
  const placed = new Map<number, CropId>();
  const left = [...crops];
  const cropAt = (tile: number): string | null => placed.get(tile) ?? world.farm.tiles[tile]?.crop ?? world.farm.tiles[tile]?.guard?.kind ?? null;
  const score = (tile: number, crop: CropId): number => {
    const sides = neighborsOf(tile).map(cropAt);
    const liked = sides.includes(LIKES[crop]) ? 2 : 0;
    const likedBy = sides.some((side) => side !== null && side in LIKES && LIKES[side as CropId] === crop) ? 1 : 0;
    return liked + likedBy - (world.farm.tiles[tile]?.last === crop ? 3 : 0);
  };
  for (const tile of empty) {
    const best = [...new Set(left)].sort((a, b) => score(tile, b) - score(tile, a))[0];
    if (!best) break;
    placed.set(tile, best);
    left.splice(left.indexOf(best), 1);
  }
  return empty.map((tile) => placed.get(tile) ?? "carrot");
}

const careful: Pair = {
  sow: (world, empty) => {
    const [bought, crops] = buyFor(world, wanted(world.farm.day, empty.length));
    return [bought, arrange(bought, empty, crops)];
  },
  composts: true,
};

function cook(world: World, dish: DishId): World | null {
  if (!hasCropsFor(world.farm.crops, dish)) return null;
  const steps: readonly ((now: World) => World)[] = [
    (now) => stepKitchen(useKitchen(now, playerIn(now, 0), { kind: "chop", dish }), CHOP_SECONDS),
    (now) => stepKitchen(useKitchen(now, playerIn(now, 0), { kind: "cook", stove: 0 }), COOK_SECONDS),
    (now) => useKitchen(now, playerIn(now, 0), { kind: "take", stove: 0 }),
    (now) => useKitchen(now, playerIn(now, 0), { kind: "deliver" }),
  ];
  return steps.reduce((now, step) => step(now), moved(world, KITCHEN.board));
}

/** The order first, then the dearest dishes the store still allows, all in the crate before the van comes. */
function kitchen(world: World): World {
  const ordered = DISH_IDS.flatMap((dish) => Array.from({ length: world.farm.order[dish] }, () => dish));
  const byPrice = [...DISH_IDS].sort((a, b) => DISHES[b].price - DISHES[a].price);
  let now = world;
  for (let cooked = 0; cooked < DISHES_A_DAY; cooked += 1) {
    const dish = ordered[cooked] ?? byPrice.find((each) => hasCropsFor(now.farm.crops, each));
    const next = dish ? cook(now, dish) : null;
    if (!next) {
      if (cooked >= ordered.length) break;
      continue;
    }
    now = next;
  }
  return now;
}

function harvest(world: World): World {
  return world.farm.tiles.reduce((now, _, tile) => (now.farm.tiles[tile] && isReady(now.farm.tiles[tile]) ? harvestAt(now, 0, tile) : now), world);
}

const sowAt = (world: World, tile: number, what: Sowable): World => {
  const there = moved(world, tileCenter(tile));
  return sow(there, playerIn(there, 0), tile, what);
};

function plant(world: World, pair: Pair): World {
  const empty = world.farm.tiles.flatMap((tile, index) => (tile.crop === null && tile.guard === null ? [index] : []));
  const [bought, crops] = pair.sow(world, empty);
  return empty.reduce((now, tile, index) => sowAt(now, tile, crops[index] ?? "carrot"), bought);
}

function compost(world: World): World {
  let now = moved(world, COMPOST_HEAP);
  while (Object.values(now.farm.byproducts).some((count) => count >= AMMO_KEPT + COMPOST.byproducts)) now = doFarm(now, playerIn(now, 0), { kind: "compost" });
  const poor = now.farm.tiles.flatMap((tile, index) => (tile.soil < SOIL.most && tile.crop !== null ? [index] : []));
  return poor.reduce((each, tile) => sowAt(each, tile, "compost"), now);
}

const water = (world: World): World => ({ ...world, farm: { ...world.farm, tiles: world.farm.tiles.map((tile) => (isThirsty(tile) ? { ...tile, watered: true } : tile)) } });

/** One day and its night: pick, cook and sell, sow, compost, water, then a night that costs nothing. */
function day(world: World, pair: Pair, fine: boolean): World {
  const started = startDayIfReady({ ...world, players: world.players.map((each) => ({ ...each, ready: true })) });
  const picked = harvest(started);
  const judged = fine ? picked : { ...picked, farm: { ...picked.farm, fine: NO_FINE } };
  const sown = plant(sendVanOff(welcomeVan(kitchen(judged))), pair);
  const tended = water(pair.composts ? compost(sown) : sown);
  return { ...endNight(tended, 0), events: [] };
}

/** Money after ten days, averaged over the farms. `fine` false counts every crop as plain. */
function moneyAfter(pair: Pair, fine = true): number {
  const play = (seed: number) => Array.from({ length: DAYS }).reduce<World>((world) => day(world, pair, fine), {
    farm: newFarm(seed),
    players: [newPlayer(0, "One"), newPlayer(1, "Two")],
    shots: [],
    events: [],
  });
  return FARMS.reduce((sum, seed) => sum + play(seed).farm.money, 0) / FARMS.length;
}

describe("simulated pairs over ten days", () => {
  /** How much more a pair ends with because its good and golden crops pay more, against the same pair with plain crops only. */
  const gain = (pair: Pair) => moneyAfter(pair) / moneyAfter(pair, false) - 1;

  test("good crops raise an average pair's money by at most about 15%, so they are a reward and not the economy", () => {
    expect(gain(average)).toBeGreaterThan(0.05);
    expect(gain(average)).toBeLessThan(0.15);
  });

  test("a pair that rotates, pairs neighbors and composts gains far more from quality, carrots everywhere almost nothing", () => {
    expect(gain(careful)).toBeGreaterThan(gain(average) * 2);
    expect(gain(plain)).toBeLessThan(0.03);
  });
});
